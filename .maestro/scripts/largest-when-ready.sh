#!/bin/bash
# Capture-only: Android's largest text once the flow has signed up (mark-ready.js).
for i in $(seq 1 600); do
  if curl -s -H 'Authorization: Bearer owner' 'http://127.0.0.1:8080/v1/projects/demo-revisely/databases/(default)/documents/e2e/ready' | grep -q fields; then
    adb shell settings put system font_scale 1.3
    exit 0
  fi
  sleep 2
done
