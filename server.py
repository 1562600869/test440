#!/usr/bin/env python3
# -*- coding: utf-8 -*-
import http.server
import socketserver
import json
import os
import urllib.parse
import time

PORT = 8080
DATA_FILE = 'data.json'


def load_data():
    if os.path.exists(DATA_FILE):
        with open(DATA_FILE, 'r', encoding='utf-8') as f:
            return json.load(f)
    return {'members': [], 'relations': []}


def save_data(data):
    with open(DATA_FILE, 'w', encoding='utf-8') as f:
        f.write(json.dumps(data, ensure_ascii=False, indent=2))


def parse_gedcom(content):
    lines = content.split('\n')
    members = []
    relations = []
    individuals = {}
    families = {}

    current_individual = None
    current_family = None
    last_tag_1 = None

    for line in lines:
        line = line.strip()
        if not line:
            continue
        parts = line.split(' ', 2)
        if len(parts) < 2:
            continue
        level = int(parts[0])
        tag = parts[1]
        value = parts[2] if len(parts) > 2 else ''

        if level == 0:
            current_individual = None
            current_family = None
            last_tag_1 = None
            if tag.startswith('@') and tag.endswith('@'):
                xref = tag
                if value == 'INDI':
                    current_individual = {
                        'id': xref,
                        'name': '',
                        'gender': '',
                        'birthDate': '',
                        'deathDate': '',
                        'birthPlace': '',
                        'occupation': '',
                        'photo': '',
                        'bio': ''
                    }
                    individuals[xref] = current_individual
                    members.append(current_individual)
        elif level == 1:
            last_tag_1 = tag
            if current_individual:
                if tag == 'NAME':
                    name = value.replace('/', '')
                    current_individual['name'] = name.strip()
                elif tag == 'SEX':
                    current_individual['gender'] = value
                elif tag == 'OCCU':
                    current_individual['occupation'] = value
                elif tag == 'NOTE':
                    current_individual['bio'] = value
                elif tag == 'OBJE':
                    current_individual['photo'] = value
        elif level == 2:
            if current_individual:
                if tag == 'DATE':
                    if last_tag_1 == 'BIRT':
                        current_individual['birthDate'] = value
                    elif last_tag_1 == 'DEAT':
                        current_individual['deathDate'] = value
                elif tag == 'PLAC':
                    if last_tag_1 == 'BIRT':
                        current_individual['birthPlace'] = value

    current_family = None
    last_tag_1 = None

    for line in lines:
        line = line.strip()
        if not line:
            continue
        parts = line.split(' ', 2)
        if len(parts) < 2:
            continue
        level = int(parts[0])
        tag = parts[1]
        value = parts[2] if len(parts) > 2 else ''

        if level == 0:
            current_family = None
            last_tag_1 = None
            if tag.startswith('@') and tag.endswith('@'):
                xref = tag
                if value == 'FAM':
                    current_family = {
                        'id': xref,
                        'husband': '',
                        'wife': '',
                        'children': []
                    }
                    families[xref] = current_family
        elif level == 1:
            last_tag_1 = tag
            if current_family:
                if tag == 'HUSB' and value in individuals:
                    current_family['husband'] = value
                elif tag == 'WIFE' and value in individuals:
                    current_family['wife'] = value
                elif tag == 'CHIL' and value in individuals:
                    current_family['children'].append(value)

    for fid, fam in families.items():
        if fam['husband'] and fam['wife']:
            relations.append({
                'id': 'r_' + str(len(relations)),
                'type': 'spouse',
                'from': fam['husband'],
                'to': fam['wife']
            })
        for child in fam['children']:
            if fam['husband']:
                relations.append({
                    'id': 'r_' + str(len(relations)),
                    'type': 'father',
                    'from': fam['husband'],
                    'to': child
                })
            if fam['wife']:
                relations.append({
                    'id': 'r_' + str(len(relations)),
                    'type': 'mother',
                    'from': fam['wife'],
                    'to': child
                })

    return members, relations


def export_gedcom(data):
    members = data['members']
    relations = data['relations']
    lines = []
    lines.append('0 HEAD')
    lines.append('1 GEDC')
    lines.append('2 VERS 5.5.1')
    lines.append('2 CHAR UTF-8')
    lines.append('1 SOUR FAMILY_TREE')
    lines.append('2 NAME Family Tree System')

    for member in members:
        lines.append(f"0 {member['id']} INDI")
        if member.get('name'):
            name_parts = member['name'].split()
            if len(name_parts) == 1:
                lines.append(f"1 NAME /{name_parts[0]}/")
            else:
                lines.append(f"1 NAME {name_parts[0]} /{' '.join(name_parts[1:])}/")
        if member.get('gender'):
            lines.append(f"1 SEX {member['gender']}")
        if member.get('birthDate'):
            lines.append('1 BIRT')
            lines.append(f"2 DATE {member['birthDate']}")
        if member.get('birthPlace'):
            lines.append('1 BIRT')
            lines.append(f"2 PLAC {member['birthPlace']}")
        if member.get('deathDate'):
            lines.append('1 DEAT')
            lines.append(f"2 DATE {member['deathDate']}")
        if member.get('occupation'):
            lines.append(f"1 OCCU {member['occupation']}")
        if member.get('bio'):
            lines.append(f"1 NOTE {member['bio']}")

    family_count = 0
    spouse_processed = set()
    for rel in relations:
        if rel['type'] == 'spouse':
            key = tuple(sorted([rel['from'], rel['to']]))
            if key in spouse_processed:
                continue
            spouse_processed.add(key)
            husband = rel['from']
            wife = rel['to']
            children = []
            for r2 in relations:
                if r2['type'] in ['father', 'mother'] and r2['from'] == husband:
                    if r2['to'] not in children:
                        children.append(r2['to'])
            family_count += 1
            fid = f'@F{family_count}@'
            lines.append(f'0 {fid} FAM')
            lines.append(f'1 HUSB {husband}')
            lines.append(f'1 WIFE {wife}')
            for child in children:
                lines.append(f'1 CHIL {child}')

    lines.append('0 TRLR')
    return '\n'.join(lines)


class RequestHandler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type')
        super().end_headers()

    def do_OPTIONS(self):
        self.send_response(200)
        self.end_headers()

    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path == '/':
            self.path = '/index.html'
            return super().do_GET()
        elif parsed.path == '/api/data':
            data = load_data()
            self.send_response(200)
            self.send_header('Content-Type', 'application/json; charset=utf-8')
            self.end_headers()
            self.wfile.write(json.dumps(data, ensure_ascii=False).encode('utf-8'))
        elif parsed.path == '/api/export':
            data = load_data()
            gedcom = export_gedcom(data)
            self.send_response(200)
            self.send_header('Content-Type', 'text/plain; charset=utf-8')
            self.send_header('Content-Disposition', 'attachment; filename="family.ged"')
            self.end_headers()
            self.wfile.write(gedcom.encode('utf-8'))
        else:
            return super().do_GET()

    def do_POST(self):
        parsed = urllib.parse.urlparse(self.path)
        content_length = int(self.headers.get('Content-Length', 0))
        body = self.rfile.read(content_length).decode('utf-8')

        if parsed.path == '/api/member':
            data = load_data()
            member = json.loads(body)
            member['id'] = 'I' + str(len(data['members']) + 1) + '_' + str(int(time.time() * 1000))
            data['members'].append(member)
            save_data(data)
            self.send_response(200)
            self.send_header('Content-Type', 'application/json; charset=utf-8')
            self.end_headers()
            self.wfile.write(json.dumps(member, ensure_ascii=False).encode('utf-8'))

        elif parsed.path == '/api/relation':
            data = load_data()
            relation = json.loads(body)
            relation['id'] = 'R' + str(len(data['relations']) + 1) + '_' + str(int(time.time() * 1000))
            data['relations'].append(relation)
            save_data(data)
            self.send_response(200)
            self.send_header('Content-Type', 'application/json; charset=utf-8')
            self.end_headers()
            self.wfile.write(json.dumps(relation, ensure_ascii=False).encode('utf-8'))

        elif parsed.path == '/api/import':
            data = load_data()
            members, relations = parse_gedcom(body)
            existing_ids = {m['id'] for m in data['members']}
            for m in members:
                if m['id'] not in existing_ids:
                    data['members'].append(m)
            for r in relations:
                r['id'] = 'R' + str(len(data['relations']) + 1) + '_' + str(int(time.time() * 1000))
                data['relations'].append(r)
            save_data(data)
            self.send_response(200)
            self.send_header('Content-Type', 'application/json; charset=utf-8')
            self.end_headers()
            self.wfile.write(json.dumps({'members': len(members), 'relations': len(relations)}, ensure_ascii=False).encode('utf-8'))

        elif parsed.path == '/api/save':
            data = json.loads(body)
            save_data(data)
            self.send_response(200)
            self.send_header('Content-Type', 'application/json; charset=utf-8')
            self.end_headers()
            self.wfile.write(json.dumps({'status': 'success'}, ensure_ascii=False).encode('utf-8'))
        else:
            self.send_response(404)
            self.send_header('Content-Type', 'text/plain; charset=utf-8')
            self.end_headers()
            self.wfile.write(b'404 Not Found')

    def do_PUT(self):
        parsed = urllib.parse.urlparse(self.path)
        content_length = int(self.headers.get('Content-Length', 0))
        body = self.rfile.read(content_length).decode('utf-8')

        if parsed.path.startswith('/api/member/'):
            member_id = parsed.path.split('/')[-1]
            updated = json.loads(body)
            data = load_data()
            for i, m in enumerate(data['members']):
                if m['id'] == member_id:
                    data['members'][i] = updated
                    break
            save_data(data)
            self.send_response(200)
            self.send_header('Content-Type', 'application/json; charset=utf-8')
            self.end_headers()
            self.wfile.write(json.dumps(updated, ensure_ascii=False).encode('utf-8'))
        else:
            self.send_response(404)
            self.send_header('Content-Type', 'text/plain; charset=utf-8')
            self.end_headers()
            self.wfile.write(b'404 Not Found')

    def do_DELETE(self):
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path.startswith('/api/member/'):
            member_id = parsed.path.split('/')[-1]
            data = load_data()
            data['members'] = [m for m in data['members'] if m['id'] != member_id]
            data['relations'] = [r for r in data['relations'] if r['from'] != member_id and r['to'] != member_id]
            save_data(data)
            self.send_response(200)
            self.send_header('Content-Type', 'application/json; charset=utf-8')
            self.end_headers()
            self.wfile.write(json.dumps({'status': 'success'}, ensure_ascii=False).encode('utf-8'))
        elif parsed.path.startswith('/api/relation/'):
            rel_id = parsed.path.split('/')[-1]
            data = load_data()
            data['relations'] = [r for r in data['relations'] if r['id'] != rel_id]
            save_data(data)
            self.send_response(200)
            self.send_header('Content-Type', 'application/json; charset=utf-8')
            self.end_headers()
            self.wfile.write(json.dumps({'status': 'success'}, ensure_ascii=False).encode('utf-8'))
        else:
            self.send_response(404)
            self.send_header('Content-Type', 'text/plain; charset=utf-8')
            self.end_headers()
            self.wfile.write(b'404 Not Found')

    def log_message(self, format, *args):
        pass


class ReusableTCPServer(socketserver.TCPServer):
    allow_reuse_address = True
    daemon_threads = True


if __name__ == '__main__':
    os.chdir(os.path.dirname(os.path.abspath(__file__)))
    with ReusableTCPServer(("", PORT), RequestHandler) as httpd:
        print(f"Server running at http://localhost:{PORT}")
        httpd.serve_forever()
