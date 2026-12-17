# Testserver (FTPS) mit Testdaten. Aufruf: ftpserver.py <wurzel> <port> <modus> <cert> <protokoll>
import sys, logging
from pyftpdlib.authorizers import DummyAuthorizer
from pyftpdlib.handlers import FTPHandler, TLS_FTPHandler
from pyftpdlib.servers import FTPServer
wurzel, port, modus, cert, prot = sys.argv[1:6]
logging.disable(logging.CRITICAL)
Basis = FTPHandler if modus == "klartext" else TLS_FTPHandler
class H(Basis):
    def pre_process_command(self, line, cmd, arg):
        with open(prot, "a") as f: f.write(cmd + (" " + arg if cmd not in ("PASS",) else "") + "\n")
        return super().pre_process_command(line, cmd, arg)
    if modus == "keinprot":
        def ftp_PROT(self, line): self.respond("536 not supported")
a = DummyAuthorizer(); a.add_user("testkonto", "TestPasswort-4711x", wurzel, perm="elradfmwMT")
H.authorizer = a; H.use_sendfile = False
if modus != "klartext":
    H.certfile = cert
    if modus == "tls": H.tls_control_required = True; H.tls_data_required = True
s = FTPServer(("127.0.0.1", int(port)), H); print("bereit", flush=True); s.serve_forever()
