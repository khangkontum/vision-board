// Vision board maker: a small public web app. See AGENTS.md.
package main

import (
	"bytes"
	"compress/gzip"
	"context"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"embed"
	"encoding/base32"
	"encoding/hex"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"html/template"
	"io"
	"io/fs"
	"log"
	"mime"
	"net"
	"net/http"
	"net/netip"
	"net/url"
	"os"
	"os/signal"
	"path/filepath"
	"regexp"
	"strings"
	"sync"
	"syscall"
	"time"
)

//go:embed web
var webFS embed.FS

const (
	maxDoc      = 1 << 20
	maxImage    = 8 << 20
	maxThumb    = 1 << 20
	maxPieces   = 500
	boardBytes  = 120 << 20 // photos one board may keep
	minFreeDisk = 2 << 30
	keepUnused  = 7 * 24 * time.Hour // a photo taken off a board can still come back by undo
)

var (
	idRe  = regexp.MustCompile(`^[a-z2-7]{16}$`)
	srcRe = regexp.MustCompile(`^/(s/[a-z]{1,20}\.webp|i/[a-z2-7]{16}/[a-z2-7]{16}\.(jpg|png|webp))$`)
)

type board struct {
	ID      string          `json:"id"`
	Key     string          `json:"key"` // sha256 of the edit key
	Share   string          `json:"share"`
	Public  bool            `json:"public"`
	Rev     int             `json:"rev"`
	Created int64           `json:"created"`
	Updated int64           `json:"updated"`
	Name    string          `json:"name"`
	Doc     json.RawMessage `json:"doc"`
}

type app struct {
	dir  string
	base string
	mu   sync.RWMutex
	// share id -> board id
	shares map[string]string
	lim    *limiter
	page   *template.Template
	static map[string]*asset
}

type asset struct {
	body, gz []byte
	typ, tag string
}

func token() string {
	b := make([]byte, 10)
	if _, err := rand.Read(b); err != nil {
		panic(err)
	}
	return strings.ToLower(base32.StdEncoding.EncodeToString(b))
}

func hash(s string) string { h := sha256.Sum256([]byte(s)); return hex.EncodeToString(h[:]) }

func (a *app) path(id string) string { return filepath.Join(a.dir, "boards", id+".json") }
func (a *app) imgDir(id string) string {
	return filepath.Join(a.dir, "img", id)
}

func (a *app) load(id string) (*board, error) {
	if !idRe.MatchString(id) {
		return nil, fs.ErrNotExist
	}
	raw, err := os.ReadFile(a.path(id))
	if err != nil {
		return nil, err
	}
	b := new(board)
	return b, json.Unmarshal(raw, b)
}

func writeFile(p string, data []byte) error {
	f, err := os.CreateTemp(filepath.Dir(p), ".tmp-*")
	if err != nil {
		return err
	}
	defer os.Remove(f.Name())
	if _, err = f.Write(data); err == nil {
		err = f.Sync()
	}
	if e := f.Close(); err == nil {
		err = e
	}
	if err != nil {
		return err
	}
	return os.Rename(f.Name(), p)
}

func (a *app) store(b *board) error {
	raw, err := json.Marshal(b)
	if err != nil {
		return err
	}
	return writeFile(a.path(b.ID), raw)
}

// checkDoc keeps what the page needs and refuses what it must never serve: foreign image addresses, huge boards.
func checkDoc(raw json.RawMessage) (string, error) {
	var d struct {
		Name   string `json:"name"`
		Pieces []struct {
			T   string `json:"t"`
			Src string `json:"src"`
		} `json:"pieces"`
	}
	if err := json.Unmarshal(raw, &d); err != nil {
		return "", errors.New("bad document")
	}
	if len(d.Pieces) > maxPieces {
		return "", errors.New("too many pieces")
	}
	for _, p := range d.Pieces {
		if p.Src != "" && !srcRe.MatchString(p.Src) {
			return "", errors.New("bad image address")
		}
	}
	n := []rune(strings.TrimSpace(d.Name))
	if len(n) > 80 {
		n = n[:80]
	}
	return string(n), nil
}

func fail(w http.ResponseWriter, code int, msg string) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(code)
	json.NewEncoder(w).Encode(map[string]string{"error": msg})
}

func reply(w http.ResponseWriter, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	json.NewEncoder(w).Encode(v)
}

func clientIP(r *http.Request) string {
	// a reverse proxy in front appends the visitor as the last entry
	if f := r.Header.Get("X-Forwarded-For"); f != "" {
		p := strings.Split(f, ",")
		return strings.TrimSpace(p[len(p)-1])
	}
	h, _, _ := net.SplitHostPort(r.RemoteAddr)
	return h
}

// owned finds the board and checks the edit key. Same answer for a wrong key and a missing board.
func (a *app) owned(w http.ResponseWriter, r *http.Request) *board {
	b, err := a.load(r.PathValue("id"))
	if err == nil && subtle.ConstantTimeCompare([]byte(hash(r.Header.Get("X-Key"))), []byte(b.Key)) == 1 {
		return b
	}
	fail(w, 404, "not found")
	return nil
}

func freeDisk(dir string) uint64 {
	var s syscall.Statfs_t
	if syscall.Statfs(dir, &s) != nil {
		return 0
	}
	return s.Bavail * uint64(s.Bsize)
}

func (a *app) create(w http.ResponseWriter, r *http.Request) {
	if !a.lim.ok("new:"+clientIP(r), 40, time.Hour) {
		fail(w, 429, "slow down")
		return
	}
	if freeDisk(a.dir) < minFreeDisk {
		fail(w, 507, "full")
		return
	}
	var in struct {
		Doc json.RawMessage `json:"doc"`
	}
	if json.NewDecoder(http.MaxBytesReader(w, r.Body, maxDoc)).Decode(&in) != nil {
		fail(w, 400, "bad request")
		return
	}
	name, err := checkDoc(in.Doc)
	if err != nil {
		fail(w, 400, err.Error())
		return
	}
	key := token() + token()
	now := time.Now().Unix()
	b := &board{ID: token(), Key: hash(key), Share: token(), Rev: 1, Created: now, Updated: now, Name: name, Doc: in.Doc}
	a.mu.Lock()
	defer a.mu.Unlock()
	if err := a.store(b); err != nil {
		log.Print(err)
		fail(w, 500, "could not save")
		return
	}
	a.shares[b.Share] = b.ID
	reply(w, map[string]any{"id": b.ID, "key": key, "rev": b.Rev})
}

func (a *app) get(w http.ResponseWriter, r *http.Request) {
	a.mu.RLock()
	defer a.mu.RUnlock()
	if b := a.owned(w, r); b != nil {
		reply(w, map[string]any{"doc": b.Doc, "rev": b.Rev, "public": b.Public, "share": b.Share})
	}
}

func (a *app) put(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Doc json.RawMessage `json:"doc"`
		Rev int             `json:"rev"`
	}
	if json.NewDecoder(http.MaxBytesReader(w, r.Body, maxDoc)).Decode(&in) != nil {
		fail(w, 400, "bad request")
		return
	}
	name, err := checkDoc(in.Doc)
	if err != nil {
		fail(w, 400, err.Error())
		return
	}
	a.mu.Lock()
	defer a.mu.Unlock()
	b := a.owned(w, r)
	if b == nil {
		return
	}
	if in.Rev != b.Rev {
		fail(w, 409, "changed elsewhere")
		return
	}
	b.Doc, b.Name, b.Rev, b.Updated = in.Doc, name, b.Rev+1, time.Now().Unix()
	if err := a.store(b); err != nil {
		log.Print(err)
		fail(w, 500, "could not save")
		return
	}
	reply(w, map[string]any{"rev": b.Rev})
}

func (a *app) setShare(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Public bool `json:"public"`
	}
	if json.NewDecoder(http.MaxBytesReader(w, r.Body, 1000)).Decode(&in) != nil {
		fail(w, 400, "bad request")
		return
	}
	a.mu.Lock()
	defer a.mu.Unlock()
	b := a.owned(w, r)
	if b == nil {
		return
	}
	b.Public = in.Public
	if err := a.store(b); err != nil {
		fail(w, 500, "could not save")
		return
	}
	reply(w, map[string]any{"public": b.Public, "share": b.Share})
}

func (a *app) remove(id string) error {
	b, err := a.load(id)
	if err != nil {
		return err
	}
	delete(a.shares, b.Share)
	os.Remove(filepath.Join(a.dir, "thumb", id+".jpg"))
	os.RemoveAll(a.imgDir(id))
	return os.Remove(a.path(id))
}

func (a *app) del(w http.ResponseWriter, r *http.Request) {
	a.mu.Lock()
	defer a.mu.Unlock()
	if b := a.owned(w, r); b != nil {
		if err := a.remove(b.ID); err != nil {
			fail(w, 500, "could not delete")
			return
		}
		reply(w, map[string]bool{"ok": true})
	}
}

func sniff(b []byte) string {
	switch {
	case bytes.HasPrefix(b, []byte("\xff\xd8\xff")):
		return "jpg"
	case bytes.HasPrefix(b, []byte("\x89PNG\r\n\x1a\n")):
		return "png"
	case len(b) > 12 && string(b[:4]) == "RIFF" && string(b[8:12]) == "WEBP":
		return "webp"
	}
	return ""
}

func dirSize(d string) (n int64) {
	es, _ := os.ReadDir(d)
	for _, e := range es {
		if i, err := e.Info(); err == nil {
			n += i.Size()
		}
	}
	return
}

func (a *app) upload(w http.ResponseWriter, r *http.Request) {
	if !a.lim.ok("img:"+clientIP(r), 600, time.Hour) {
		fail(w, 429, "slow down")
		return
	}
	a.mu.RLock()
	b := a.owned(w, r)
	a.mu.RUnlock()
	if b == nil {
		return
	}
	data, err := io.ReadAll(http.MaxBytesReader(w, r.Body, maxImage))
	if err != nil {
		fail(w, 413, "too big")
		return
	}
	ext := sniff(data)
	if ext == "" {
		fail(w, 415, "not an image")
		return
	}
	if dirSize(a.imgDir(b.ID))+int64(len(data)) > boardBytes || freeDisk(a.dir) < minFreeDisk {
		fail(w, 507, "full")
		return
	}
	name := token() + "." + ext
	a.mu.RLock() // not while the board is being deleted
	defer a.mu.RUnlock()
	if _, err := os.Stat(a.path(b.ID)); err != nil {
		fail(w, 404, "not found")
		return
	}
	if err = os.MkdirAll(a.imgDir(b.ID), 0o750); err == nil {
		err = writeFile(filepath.Join(a.imgDir(b.ID), name), data)
	}
	if err != nil {
		log.Print(err)
		fail(w, 500, "could not save")
		return
	}
	reply(w, map[string]string{"src": "/i/" + b.ID + "/" + name})
}

func (a *app) image(w http.ResponseWriter, r *http.Request) {
	p := "/i/" + r.PathValue("id") + "/" + r.PathValue("name")
	if !srcRe.MatchString(p) {
		http.NotFound(w, r)
		return
	}
	w.Header().Set("Content-Type", mime.TypeByExtension(filepath.Ext(p)))
	w.Header().Set("Cache-Control", "public, max-age=31536000, immutable")
	w.Header().Set("Content-Security-Policy", "default-src 'none'")
	f := filepath.Join(a.imgDir(r.PathValue("id")), r.PathValue("name"))
	if _, err := os.Stat(f); err != nil {
		w.Header().Del("Cache-Control")
		http.NotFound(w, r)
		return
	}
	http.ServeFile(w, r, f)
}

func (a *app) putThumb(w http.ResponseWriter, r *http.Request) {
	a.mu.RLock()
	b := a.owned(w, r)
	a.mu.RUnlock()
	if b == nil {
		return
	}
	data, err := io.ReadAll(http.MaxBytesReader(w, r.Body, maxThumb))
	if err != nil || sniff(data) != "jpg" {
		fail(w, 415, "not a jpeg")
		return
	}
	if err := writeFile(filepath.Join(a.dir, "thumb", b.ID+".jpg"), data); err != nil {
		fail(w, 500, "could not save")
		return
	}
	reply(w, map[string]bool{"ok": true})
}

// shared returns a board only while its owner keeps it public.
func (a *app) shared(share string) *board {
	a.mu.RLock()
	defer a.mu.RUnlock()
	id, ok := a.shares[share]
	if !ok {
		return nil
	}
	b, err := a.load(id)
	if err != nil || !b.Public {
		return nil
	}
	return b
}

func (a *app) viewDoc(w http.ResponseWriter, r *http.Request) {
	b := a.shared(r.PathValue("share"))
	if b == nil {
		fail(w, 404, "not found")
		return
	}
	reply(w, map[string]any{"doc": b.Doc})
}

func (a *app) viewThumb(w http.ResponseWriter, r *http.Request) {
	b := a.shared(strings.TrimSuffix(r.PathValue("file"), ".jpg"))
	if b == nil {
		http.NotFound(w, r)
		return
	}
	w.Header().Set("Content-Type", "image/jpeg")
	w.Header().Set("Cache-Control", "public, max-age=300")
	http.ServeFile(w, r, filepath.Join(a.dir, "thumb", b.ID+".jpg"))
}

// --- pictures dragged in from another site ---

func publicAddr(ip netip.Addr) bool {
	ip = ip.Unmap()
	if !ip.IsGlobalUnicast() || ip.IsPrivate() || ip.IsLoopback() || ip.IsLinkLocalUnicast() {
		return false
	}
	for _, c := range []string{"100.64.0.0/10", "192.0.0.0/24", "198.18.0.0/15", "240.0.0.0/4", "0.0.0.0/8", "64:ff9b::/96", "64:ff9b:1::/48", "2002::/16", "2001::/32"} {
		if netip.MustParsePrefix(c).Contains(ip) {
			return false
		}
	}
	return true
}

var outside = &http.Client{
	Timeout: 20 * time.Second,
	Transport: &http.Transport{
		Proxy: nil,
		DialContext: (&net.Dialer{Timeout: 6 * time.Second, Control: func(_, addr string, _ syscall.RawConn) error {
			// runs after DNS, on the address really used, so a name cannot point us inside
			ap, err := netip.ParseAddrPort(addr)
			if err != nil || !publicAddr(ap.Addr()) || (ap.Port() != 80 && ap.Port() != 443) {
				return errors.New("address not allowed")
			}
			return nil
		}}).DialContext,
		TLSHandshakeTimeout:   6 * time.Second,
		ResponseHeaderTimeout: 10 * time.Second,
		MaxIdleConns:          10,
	},
	CheckRedirect: func(r *http.Request, via []*http.Request) error {
		if len(via) > 4 || (r.URL.Scheme != "http" && r.URL.Scheme != "https") {
			return errors.New("redirect not allowed")
		}
		return nil
	},
}

func (a *app) fetch(w http.ResponseWriter, r *http.Request) {
	if !a.lim.ok("fetch:"+clientIP(r), 120, time.Hour) {
		fail(w, 429, "slow down")
		return
	}
	a.mu.RLock()
	b := a.owned(w, r)
	a.mu.RUnlock()
	if b == nil {
		return
	}
	var in struct {
		URL string `json:"url"`
	}
	if json.NewDecoder(http.MaxBytesReader(w, r.Body, 16<<10)).Decode(&in) != nil {
		fail(w, 400, "bad request")
		return
	}
	u, err := url.Parse(in.URL)
	if err != nil || (u.Scheme != "http" && u.Scheme != "https") || u.User != nil {
		fail(w, 400, "bad address")
		return
	}
	q, _ := http.NewRequestWithContext(r.Context(), "GET", u.String(), nil)
	q.Header.Set("User-Agent", "VisionBoard/1.0 (+"+a.base+")")
	q.Header.Set("Accept", "image/webp,image/png,image/jpeg")
	res, err := outside.Do(q)
	if err != nil {
		fail(w, 422, "could not fetch") // not 502: that would read as "this server is down"
		return
	}
	defer res.Body.Close()
	data, err := io.ReadAll(io.LimitReader(res.Body, 15<<20+1))
	ext := sniff(data)
	if err != nil || res.StatusCode != 200 || len(data) > 15<<20 || ext == "" {
		fail(w, 422, "not an image")
		return
	}
	w.Header().Set("Content-Type", mime.TypeByExtension("."+ext))
	w.Header().Set("Cache-Control", "no-store")
	w.Write(data)
}

// --- pages and static files ---

func (a *app) html(w http.ResponseWriter, r *http.Request, code int, mode, title, image, link string) {
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	w.Header().Set("Cache-Control", "no-cache")
	w.Header().Set("Content-Security-Policy", "default-src 'none'; script-src 'self' https://cdn.jsdelivr.net/npm/@mediapipe/ 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' blob: data:; connect-src 'self' blob: https://cdn.jsdelivr.net/npm/@mediapipe/ https://storage.googleapis.com/mediapipe-models/; manifest-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'")
	if mode == "view" || mode == "edit" {
		w.Header().Set("X-Robots-Tag", "noindex")
	}
	w.WriteHeader(code)
	if err := a.page.Execute(w, map[string]string{"Mode": mode, "Title": title, "Image": image, "URL": link}); err != nil {
		log.Print(err)
	}
}

func (a *app) view(w http.ResponseWriter, r *http.Request) {
	b := a.shared(r.PathValue("share"))
	if b == nil {
		a.html(w, r, 404, "gone", "Vision board", "", "")
		return
	}
	t := b.Name
	if t == "" {
		t = "Vision board"
	}
	img := ""
	if _, err := os.Stat(filepath.Join(a.dir, "thumb", b.ID+".jpg")); err == nil {
		img = fmt.Sprintf("%s/o/%s.jpg?%d", a.base, b.Share, b.Rev)
	}
	a.html(w, r, 200, "view", t, img, a.base+"/v/"+b.Share)
}

func (a *app) loadStatic() error {
	a.static = map[string]*asset{}
	return fs.WalkDir(webFS, "web", func(p string, d fs.DirEntry, err error) error {
		if err != nil || d.IsDir() || strings.HasSuffix(p, ".html") {
			return err
		}
		b, err := webFS.ReadFile(p)
		if err != nil {
			return err
		}
		ext := filepath.Ext(p)
		typ := map[string]string{".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".wasm": "application/wasm", ".webp": "image/webp", ".tflite": "application/octet-stream", ".svg": "image/svg+xml", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg"}[ext]
		s := &asset{body: b, typ: typ, tag: `"` + hash(string(b))[:16] + `"`}
		if ext != ".webp" && ext != ".png" && ext != ".jpg" {
			var z bytes.Buffer
			g := gzip.NewWriter(&z)
			g.Write(b)
			g.Close()
			s.gz = z.Bytes()
		}
		a.static[strings.TrimPrefix(p, "web/")] = s
		return nil
	})
}

func (a *app) serveStatic(w http.ResponseWriter, r *http.Request) {
	s := a.static[strings.TrimPrefix(r.URL.Path, "/")]
	if s == nil {
		a.html(w, r, 404, "gone", "Vision board", "", "")
		return
	}
	h := w.Header()
	h.Set("Content-Type", s.typ)
	h.Set("ETag", s.tag)
	h.Set("Vary", "Accept-Encoding")
	if strings.HasPrefix(r.URL.Path, "/m/") || strings.HasPrefix(r.URL.Path, "/s/") || r.URL.RawQuery != "" {
		h.Set("Cache-Control", "public, max-age=2592000")
	} else {
		h.Set("Cache-Control", "no-cache")
	}
	if r.Header.Get("If-None-Match") == s.tag {
		w.WriteHeader(304)
		return
	}
	b := s.body
	if s.gz != nil && strings.Contains(r.Header.Get("Accept-Encoding"), "gzip") {
		h.Set("Content-Encoding", "gzip")
		b = s.gz
	}
	h.Set("Content-Length", fmt.Sprint(len(b)))
	w.Write(b)
}

// --- limits and cleaning ---

type limiter struct {
	mu sync.Mutex
	m  map[string]*window
}
type window struct {
	end time.Time
	n   int
}

func (l *limiter) ok(k string, max int, d time.Duration) bool {
	l.mu.Lock()
	defer l.mu.Unlock()
	now := time.Now()
	if len(l.m) > 20000 {
		for k, v := range l.m {
			if now.After(v.end) {
				delete(l.m, k)
			}
		}
	}
	v := l.m[k]
	if v == nil || now.After(v.end) {
		v = &window{end: now.Add(d)}
		l.m[k] = v
	}
	v.n++
	return v.n <= max
}

// clean deletes photos that no board has used for a week.
func (a *app) clean() {
	dirs, _ := os.ReadDir(filepath.Join(a.dir, "img"))
	for _, d := range dirs {
		a.mu.Lock()
		raw, err := os.ReadFile(a.path(d.Name()))
		if err == nil {
			files, _ := os.ReadDir(a.imgDir(d.Name()))
			for _, f := range files {
				i, e := f.Info()
				if e == nil && time.Since(i.ModTime()) > keepUnused && !bytes.Contains(raw, []byte(f.Name())) {
					os.Remove(filepath.Join(a.imgDir(d.Name()), f.Name()))
				}
			}
		}
		a.mu.Unlock()
	}
}

func (a *app) index() error {
	a.shares = map[string]string{}
	es, err := os.ReadDir(filepath.Join(a.dir, "boards"))
	if err != nil {
		return err
	}
	for _, e := range es {
		if id, ok := strings.CutSuffix(e.Name(), ".json"); ok {
			b, err := a.load(id)
			if err != nil {
				log.Printf("skip %s: %v", id, err)
				continue
			}
			a.shares[b.Share] = b.ID
		}
	}
	return nil
}

func (a *app) routes() http.Handler {
	m := http.NewServeMux()
	m.HandleFunc("POST /api/boards", a.create)
	m.HandleFunc("GET /api/b/{id}", a.get)
	m.HandleFunc("PUT /api/b/{id}", a.put)
	m.HandleFunc("DELETE /api/b/{id}", a.del)
	m.HandleFunc("POST /api/b/{id}/share", a.setShare)
	m.HandleFunc("POST /api/b/{id}/img", a.upload)
	m.HandleFunc("POST /api/b/{id}/fetch", a.fetch)
	m.HandleFunc("PUT /api/b/{id}/thumb", a.putThumb)
	m.HandleFunc("GET /api/v/{share}", a.viewDoc)
	m.HandleFunc("GET /v/{share}", a.view)
	m.HandleFunc("GET /o/{file}", a.viewThumb)
	m.HandleFunc("GET /i/{id}/{name}", a.image)
	m.HandleFunc("GET /healthz", func(w http.ResponseWriter, _ *http.Request) { io.WriteString(w, "ok") })
	m.HandleFunc("GET /b/{id}", func(w http.ResponseWriter, r *http.Request) { a.html(w, r, 200, "edit", "Vision board", "", "") })
	m.HandleFunc("GET /{$}", func(w http.ResponseWriter, r *http.Request) {
		a.html(w, r, 200, "home", "Vision board", a.base+"/s/preview.jpg", a.base+"/")
	})
	m.HandleFunc("GET /", a.serveStatic)
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		h := w.Header()
		h.Set("X-Content-Type-Options", "nosniff")
		h.Set("Referrer-Policy", "no-referrer")
		m.ServeHTTP(w, r)
	})
}

func main() {
	dir := flag.String("data", "data", "data folder")
	addr := flag.String("addr", "127.0.0.1:8000", "listen address")
	base := flag.String("base", "http://127.0.0.1:8000", "public address, used in shared links")
	rm := flag.String("rm", "", "delete one board by its share id or board id, then exit (stop the service first)")
	flag.Parse()
	a := &app{dir: *dir, base: *base, lim: &limiter{m: map[string]*window{}}}
	for _, d := range []string{"boards", "img", "thumb"} {
		if err := os.MkdirAll(filepath.Join(*dir, d), 0o750); err != nil {
			log.Fatal(err)
		}
	}
	if err := a.index(); err != nil {
		log.Fatal(err)
	}
	if *rm != "" {
		id := *rm
		if s, ok := a.shares[id]; ok {
			id = s
		}
		if err := a.remove(id); err != nil {
			log.Fatal(err)
		}
		fmt.Println("deleted", id)
		return
	}
	if err := a.loadStatic(); err != nil {
		log.Fatal(err)
	}
	a.page = template.Must(template.ParseFS(webFS, "web/index.html"))
	go func() {
		for ; ; time.Sleep(24 * time.Hour) {
			a.clean()
		}
	}()
	s := &http.Server{Addr: *addr, Handler: a.routes(), ReadHeaderTimeout: 10 * time.Second, ReadTimeout: 5 * time.Minute, WriteTimeout: 5 * time.Minute, IdleTimeout: 2 * time.Minute}
	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGTERM, os.Interrupt)
	defer stop()
	go func() {
		<-ctx.Done()
		c, cancel := context.WithTimeout(context.Background(), 8*time.Second)
		defer cancel()
		s.Shutdown(c)
	}()
	log.Printf("listening on %s, %d boards", *addr, len(a.shares))
	if err := s.ListenAndServe(); err != http.ErrServerClosed {
		log.Fatal(err)
	}
}
