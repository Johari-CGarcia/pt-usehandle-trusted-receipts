#!/usr/bin/env python3
"""Read-only synthetic Brújula portal. Python standard library only."""
from __future__ import annotations
import argparse
import html
import json
import secrets
from datetime import date, timedelta
from http.cookies import SimpleCookie
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlsplit

ROOT = Path(__file__).resolve().parent
CLOCK = '2026-11-10T15:00:00Z'

def esc(value):
    return html.escape(str(value), quote=True)

def page(title, content, broker=None):
    nav = ('<nav aria-label="Records"><a href="/receipts">Receipts</a><a href="/policies">Policies</a>'
           '<a href="/help">Help</a></nav><form method="post" action="/logout"><button>Sign out</button></form>') if broker else ''
    return ('<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
            f'<title>{esc(title)} · Brújula</title><link rel="stylesheet" href="/static/tokens.css"><link rel="stylesheet" href="/static/style.css">'
            '</head><body><a class="skip" href="#main">Skip to records</a><header><a class="brand" href="/">Brújula <span>Seguros</span></a>'
            f'{nav}</header><main id="main">{content}</main><footer>Fictional carrier · Synthetic records · Lab clock {CLOCK}</footer></body></html>')

def login(error=''):
    return page('Broker access', '<section class="login"><h1>Access your book</h1>'
                + (f'<p role="alert">{esc(error)}</p>' if error else '')
                + '<form method="post" action="/login" class="login-form"><label for="username">Broker</label>'
                '<input name="username" id="username" autocomplete="username" required><label for="password">Password</label>'
                '<input name="password" id="password" type="password" autocomplete="current-password" required>'
                '<button>Open broker book</button></form><p>Demo: alder or birch · password demo.</p></section>')

def state(row, day):
    if row['status'] == 'paid':
        return 'Paid'
    deadline = date.fromisoformat(row['due_date']) + timedelta(days=30)
    return 'Overdue' if date.fromisoformat(day) > deadline else 'Pending'

class Portal(ThreadingHTTPServer):
    daemon_threads = True
    def __init__(self, address, snapshot):
        self.data = json.loads((ROOT / f'brujula-{snapshot}.json').read_text())
        self.sessions = {}
        super().__init__(address, Handler)

class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass
    def respond(self, code, body='', kind='text/html; charset=utf-8', headers=None):
        raw = body.encode() if isinstance(body, str) else body
        self.send_response(code)
        for k, v in {'Content-Type':kind,'Content-Length':str(len(raw)),'Cache-Control':'no-store','X-Content-Type-Options':'nosniff',**(headers or {})}.items():
            self.send_header(k,v)
        self.end_headers()
        self.wfile.write(raw)
    def json(self, code, value):
        self.respond(code,json.dumps(value,ensure_ascii=False),'application/json; charset=utf-8')
    def session(self):
        c=SimpleCookie()
        try:
            c.load(self.headers.get('Cookie',''))
        except Exception:
            return None
        return self.server.sessions.get(c['portal_session'].value) if 'portal_session' in c else None
    def do_POST(self):
        if self.path == '/logout':
            c=SimpleCookie(); c.load(self.headers.get('Cookie',''))
            if 'portal_session' in c:
                self.server.sessions.pop(c['portal_session'].value,None)
            self.respond(303,headers={'Location':'/login','Set-Cookie':'portal_session=; Max-Age=0; Path=/; HttpOnly; SameSite=Lax'})
            return
        if self.path != '/login':
            self.json(405,{'error':'read_only'}); return
        try:
            length=int(self.headers.get('Content-Length',0))
            if not 0 <= length <= 2048: raise ValueError()
            form=parse_qs(self.rfile.read(length).decode())
        except (ValueError,UnicodeError):
            self.json(400,{'error':'invalid_form'}); return
        broker=form.get('username',[''])[0]
        if broker not in self.server.data['brokers'] or form.get('password') != ['demo']:
            self.respond(401,login('Account or password not recognized.')); return
        token=secrets.token_urlsafe(24); self.server.sessions[token]=broker
        self.respond(303,headers={'Location':'/receipts','Set-Cookie':f'portal_session={token}; Path=/; HttpOnly; SameSite=Lax'})
    def do_GET(self):
        url=urlsplit(self.path); path=unquote(url.path)
        if path in ('/static/tokens.css','/static/style.css'):
            self.respond(200,(ROOT/path.lstrip('/')).read_bytes(),'text/css; charset=utf-8'); return
        if path=='/login': self.respond(200,login()); return
        broker=self.session()
        if not broker:
            if path.startswith('/api/'): self.json(401,{'error':'login_required'})
            else: self.respond(303,headers={'Location':'/login'})
            return
        if any(k in parse_qs(url.query) for k in ('broker','tenant','account')):
            self.json(400,{'error':'account_selected_by_session'}); return
        if path=='/': self.respond(303,headers={'Location':'/receipts'}); return
        if path=='/help':
            self.respond(200,page('Help','<h1>Receipt help</h1><p>Receipts have a 30-day grace period after the due date. '
                'They become overdue only after that period ends. TBD means the amount is not supplied yet.</p>'
                '<p>Payments appear as they happen. Corrections increment the revision; dates are calendar dates, not UTC instants.</p>',broker)); return
        api=path.startswith('/api/'); parts=path.removeprefix('/api').strip('/').split('/')
        if parts[0] not in ('receipts','policies') or len(parts)>2:
            self.json(404,{'error':'not_found'}); return
        entity=parts[0]; rows=self.server.data['brokers'][broker][entity]
        if len(parts)==2:
            field='receipt_id' if entity=='receipts' else 'policy_id'
            rows=[r for r in rows if r[field]==parts[1]]
            if not rows: self.json(404,{'error':'not_found'}); return
        day=self.server.data['source_as_of'][:10]
        shown=[dict(r, collection_state=state(r,day)) for r in rows] if entity=='receipts' else rows
        if api:
            self.json(200,{'broker':broker,'carrier':'brujula','source_as_of':self.server.data['source_as_of'],entity:shown}); return
        cols=['receipt_id','policy_id','customer','amount','currency','due_date','status','collection_state','revision'] if entity=='receipts' else ['policy_id','customer','currency']
        labels={'receipt_id':'Receipt','policy_id':'Policy','due_date':'Due date','collection_state':'Collection state'}
        table='<div class="table-scroll" role="region" aria-label="Source records" tabindex="0"><table><caption>'+esc(broker.title())+' source '+entity+'</caption><thead><tr>'+''.join('<th scope="col">'+labels.get(k,k.title())+'</th>' for k in cols)+'</tr></thead><tbody>'
        for row in shown:
            table+='<tr>'+''.join('<td>'+('<a href="/receipts/'+esc(row[k])+'">'+esc(row[k])+'</a>' if k=='receipt_id' else esc(row[k]))+'</td>' for k in cols)+'</tr>'
        table+='</tbody></table></div>'
        if entity=='receipts' and len(parts)==2:
            table+='<h2>Revision history</h2><pre>'+esc(json.dumps(shown[0]['revisions'],ensure_ascii=False,indent=2))+'</pre>'
        self.respond(200,page(entity.title(),'<h1>'+entity.title()+'</h1><p>'+esc(broker.title())+' · Source as of '+esc(self.server.data['source_as_of'])+'</p>'+table+'<p><a href="'+esc('/api'+path)+'">Read this response as JSON</a></p>',broker))

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--port',type=int,default=8765)
    parser.add_argument('--as-of',choices=['2026-11-09','2026-11-10'],default='2026-11-10')
    args=parser.parse_args()
    with Portal(('127.0.0.1',args.port),args.as_of) as server:
        print(f'Brújula at http://127.0.0.1:{args.port}',flush=True)
        try: server.serve_forever()
        except KeyboardInterrupt: pass
if __name__=='__main__': main()
