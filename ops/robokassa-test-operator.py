#!/usr/bin/env python3
"""Root-only loopback operator. Never prints technical passwords."""
import argparse
import http.client
import json
import os
from pathlib import Path
import re
import uuid

parser = argparse.ArgumentParser()
parser.add_argument("env_file")
parser.add_argument("action", choices=["checkout", "status"])
parser.add_argument("--order-id")
parser.add_argument("--plan", choices=["monthly", "yearly"], default="monthly")
parser.add_argument("--price", type=int, default=790)
parser.add_argument("--request-id")
args = parser.parse_args()
p = Path(args.env_file).resolve()
if not str(p).startswith("/etc/sportbuddy78/robokassa-test.") or p.name != "service.env" or os.geteuid() != 0:
    raise SystemExit("ROBO_TEST_LOCAL_ROOT_REQUIRED")
if (p.stat().st_mode & 0o077) != 0:
    raise SystemExit("ROBO_TEST_ENV_PERMISSIONS_INVALID")
key = next((line.split("=", 1)[1] for line in p.read_text().splitlines() if line.startswith("SB_ROBOKASSA_TEST_OPERATOR_KEY=")), "")
if not re.fullmatch(r"[a-f0-9]{64}", key):
    raise SystemExit("ROBO_TEST_OPERATOR_KEY_INVALID")
if args.action == "checkout":
    request_id = args.request_id or str(uuid.uuid4())
    body = {"plan": args.plan, "expectedPriceRub": args.price, "requestId": request_id}
    print("REQUEST_ID=" + request_id, flush=True)
else:
    if not args.order_id:
        raise SystemExit("ROBO_TEST_ORDER_ID_REQUIRED")
    body = {"orderId": args.order_id}
conn = http.client.HTTPConnection("127.0.0.1", 3025, timeout=15)
try:
    conn.request("POST", "/operator/" + args.action, json.dumps(body),
                 {"Authorization": "Bearer " + key, "Content-Type": "application/json"})
    response = conn.getresponse()
    content = json.loads(response.read())
    if response.status != 200:
        print("ROBO_TEST_HTTP=" + str(response.status))
        print("ROBO_TEST_ERROR=" + str(content.get("error", "UNKNOWN")))
        raise SystemExit(1)
    if content.get("test") is not True or content.get("premiumGranted") is not False or content.get("npdReceiptIssued") is not False:
        raise SystemExit("ROBO_TEST_SCOPE_INVALID")
    print("ORDER_ID=" + content["orderId"])
    print("STATUS=" + content["status"])
    if content.get("checkout"):
        print("TEST_CHECKOUT_URL=" + content["checkout"]["url"])
    print("PREMIUM_GRANTED=false")
    print("NPD_RECEIPT_ISSUED=false")
finally:
    conn.close()
