"""In-process phoenixd double for tests that need Lightning invoices and payments."""

import base64
import hashlib
import json
import secrets
import struct
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs

INCOMING_PAYMENTS_PATH = "/payments/incoming/"
WEBSOCKET_HANDSHAKE_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"
WEBSOCKET_FINAL_TEXT_FRAME = 0x81
WEBSOCKET_EXTENDED_LENGTH = 126
FAKE_NODE_INFO = {
    "nodeId": "fake-node",
    "channels": [],
    "chain": "regtest",
    "blockHeight": 0,
    "version": "fake",
}


def encode_websocket_text_frame(message: str) -> bytes:
    payload = message.encode()
    if len(payload) < WEBSOCKET_EXTENDED_LENGTH:
        frame_header = struct.pack("!BB", WEBSOCKET_FINAL_TEXT_FRAME, len(payload))
    else:
        frame_header = struct.pack(
            "!BBH", WEBSOCKET_FINAL_TEXT_FRAME, WEBSOCKET_EXTENDED_LENGTH, len(payload)
        )
    return frame_header + payload


class FakePhoenixd:
    """Serves the phoenixd endpoints used to create invoices and look up their payments."""

    def __init__(self):
        self.incoming_payments: dict[str, dict] = {}
        self._event_listeners: list = []
        self._event_listener_connected = threading.Event()
        self._http_server = ThreadingHTTPServer(
            ("127.0.0.1", 0), self._build_request_handler()
        )
        self._server_thread = threading.Thread(
            target=self._http_server.serve_forever, daemon=True
        )

    @property
    def url(self) -> str:
        return f"http://127.0.0.1:{self._http_server.server_port}"

    def start(self) -> None:
        self._server_thread.start()

    def stop(self) -> None:
        self._http_server.shutdown()
        self._http_server.server_close()

    def create_invoice(self, amount_sat: int) -> dict:
        payment_hash = secrets.token_hex(32)
        self.incoming_payments[payment_hash] = {
            "type": "incoming_payment",
            "subType": "lightning",
            "paymentHash": payment_hash,
            "isPaid": False,
            "requestedSat": amount_sat,
            "receivedSat": 0,
            "fees": 0,
            "createdAt": int(time.time() * 1000),
        }
        return {
            "amountSat": amount_sat,
            "paymentHash": payment_hash,
            "serialized": f"lnbcrt1{payment_hash}",
        }

    def receive_payment(self, payment_hash: str) -> dict:
        """Settle an invoice, notify the websocket listeners and return the payment event."""
        incoming_payment = self.incoming_payments[payment_hash]
        incoming_payment["isPaid"] = True
        incoming_payment["receivedSat"] = incoming_payment["requestedSat"]
        incoming_payment["completedAt"] = int(time.time() * 1000)
        payment_event = {
            "type": "payment_received",
            "timestamp": incoming_payment["completedAt"],
            "amountSat": incoming_payment["receivedSat"],
            "paymentHash": payment_hash,
        }
        for event_listener in list(self._event_listeners):
            event_listener.write(encode_websocket_text_frame(json.dumps(payment_event)))
        return payment_event

    def wait_for_event_listener(self, timeout_seconds: float) -> bool:
        return self._event_listener_connected.wait(timeout_seconds)

    def _register_event_listener(self, event_listener) -> None:
        self._event_listeners.append(event_listener)
        self._event_listener_connected.set()

    def _build_request_handler(self) -> type[BaseHTTPRequestHandler]:
        fake_phoenixd = self

        class PhoenixdRequestHandler(BaseHTTPRequestHandler):
            def do_GET(self):
                if self.path == "/getinfo":
                    self._respond(200, FAKE_NODE_INFO)
                    return
                if self.path == "/websocket":
                    self._serve_payment_events()
                    return
                payment_hash = self.path.removeprefix(INCOMING_PAYMENTS_PATH)
                incoming_payment = fake_phoenixd.incoming_payments.get(payment_hash)
                if incoming_payment is None:
                    self._respond(404, {"message": "Not found"})
                else:
                    self._respond(200, incoming_payment)

            def do_POST(self):
                body_length = int(self.headers.get("Content-Length", 0))
                form_fields = parse_qs(self.rfile.read(body_length).decode())
                if self.path != "/createinvoice":
                    self._respond(404, {"message": "Not found"})
                    return
                amount_sat = int(form_fields["amountSat"][0])
                self._respond(200, fake_phoenixd.create_invoice(amount_sat))

            def _serve_payment_events(self) -> None:
                handshake_key = self.headers["Sec-WebSocket-Key"]
                handshake_digest = hashlib.sha1(
                    (handshake_key + WEBSOCKET_HANDSHAKE_GUID).encode()
                ).digest()
                self.wfile.write(
                    b"HTTP/1.1 101 Switching Protocols\r\n"
                    b"Upgrade: websocket\r\n"
                    b"Connection: Upgrade\r\n"
                    b"Sec-WebSocket-Accept: "
                    + base64.b64encode(handshake_digest)
                    + b"\r\n\r\n"
                )
                fake_phoenixd._register_event_listener(self.wfile)
                while self.rfile.read(1):
                    pass
                fake_phoenixd._event_listeners.remove(self.wfile)
                self.close_connection = True

            def _respond(self, status_code: int, response_body: dict) -> None:
                encoded_body = json.dumps(response_body).encode()
                self.send_response(status_code)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(encoded_body)))
                self.end_headers()
                self.wfile.write(encoded_body)

            def log_message(self, *args):
                pass

        return PhoenixdRequestHandler
