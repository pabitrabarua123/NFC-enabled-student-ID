"use client";

import { useEffect, useRef, useState } from "react";

type Reader = EventTarget & { scan(options: { signal: AbortSignal }): Promise<void> };
type NfcWindow = Window & { NDEFReader?: new () => Reader };

export function useNfcScan() {
  const [scanning, setScanning] = useState(false);
  const [message, setMessage] = useState("");
  const activeScan = useRef<AbortController | null>(null);

  useEffect(() => () => activeScan.current?.abort(), []);

  function stop() {
    activeScan.current?.abort();
    activeScan.current = null;
    setScanning(false);
    setMessage("");
  }

  async function scan(onRead: (serial: string | null) => void) {
    if (activeScan.current) return;
    const Reader = (window as NfcWindow).NDEFReader;
    if (!window.isSecureContext || window.self !== window.top || !Reader) {
      setMessage("NFC scanning requires compatible Android Chrome on an HTTPS page. You can enter the identifier manually.");
      return;
    }

    const controller = new AbortController();
    activeScan.current = controller;
    setScanning(true);
    setMessage("Starting NFC scan…");

    function finish(feedback: string) {
      if (controller.signal.aborted) return false;
      controller.abort();
      activeScan.current = null;
      setScanning(false);
      setMessage(feedback);
      return true;
    }

    try {
      const reader = new Reader();
      reader.addEventListener("reading", (event) => {
        const serial = (event as Event & { serialNumber?: string }).serialNumber;
        if (finish(serial ? "" : "The card did not expose a readable NFC serial.")) onRead(serial || null);
      }, { signal: controller.signal });
      reader.addEventListener("readingerror", () => {
        if (finish("The phone could not read this card.")) onRead(null);
      }, { signal: controller.signal });
      await reader.scan({ signal: controller.signal });
      if (controller.signal.aborted) return;
      setMessage("Hold the card near the phone until it reads.");
      const timeout = window.setTimeout(() => finish("No card was read. Try another scan or enter the identifier manually."), 25_000);
      controller.signal.addEventListener("abort", () => window.clearTimeout(timeout), { once: true });
    } catch (error) {
      const denied = error instanceof DOMException && ["NotAllowedError", "SecurityError"].includes(error.name);
      finish(denied
        ? "NFC permission was denied. Allow NFC in Chrome or enter the identifier manually."
        : "NFC could not start. Check that NFC is enabled, or enter the identifier manually.");
    }
  }

  return { scanning, message, scan, stop };
}
