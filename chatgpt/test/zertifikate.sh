#!/bin/sh
# Erzeugt eine Test-Zertifizierungsstelle und Testzertifikate
set -e; cd "$1"
openssl req -x509 -newkey rsa:2048 -nodes -keyout ca.key -out ca.pem -days 30 -subj "/CN=Test-CA" 2>/dev/null
mk() { openssl req -newkey rsa:2048 -nodes -keyout $1.key -out $1.csr -subj "/CN=$2" 2>/dev/null
  printf "subjectAltName=DNS:$2\n" > $1.ext
  openssl x509 -req -in $1.csr -CA ca.pem -CAkey ca.key -CAcreateserial -out $1.crt $3 -extfile $1.ext 2>/dev/null; cat $1.crt $1.key > $1.pem; }
mk gut localhost "-days 30"; mk falschername anderer.server.test "-days 30"
mk abgelaufen localhost "-days -1"
openssl req -x509 -newkey rsa:2048 -nodes -keyout s.key -out s.crt -days 30 -subj "/CN=localhost" -addext "subjectAltName=DNS:localhost" 2>/dev/null; cat s.crt s.key > selbst.pem
