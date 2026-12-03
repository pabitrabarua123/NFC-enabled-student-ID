import assert from "node:assert/strict";
import { test } from "node:test";
import sharp from "sharp";
import { CARD_HEIGHT, CARD_WIDTH, demoLayout, normalizeUpload, renderCard } from "@/lib/card";
import { registrationDetails } from "@/lib/validation";

test("card renderer produces a 300 DPI PNG with visible student details", async () => {
  const photo = await sharp({ create: { width: 480, height: 600, channels: 3, background: "#b6534a" } }).jpeg().toBuffer();
  const signature = await sharp({ create: { width: 160, height: 40, channels: 3, background: "#173538" } }).png().toBuffer();
  const buffer = await renderCard({
    layout: demoLayout,
    snapshot: {
      school: "Demo & Academy", fullName: "Sam <Rivera>", department: "Arts & Humanities",
      registrationNumber: "STU-001", photoKey: "photo", signatureKey: "signature",
    },
    photo, signature,
  });
  const rendered = await sharp(buffer).metadata();
  assert.equal(rendered.format, "png");
  assert.equal(rendered.width, CARD_WIDTH);
  assert.equal(rendered.height, CARD_HEIGHT);
  assert.equal(rendered.density, 300);

  const { data, info } = await sharp(buffer).extract({ left: 317, top: 218, width: 400, height: 54 }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const darkPixels = [...data].filter((value, index) => index % info.channels === 0 && value < 90).length;
  assert.ok(darkPixels > 100, "The student name must render as visible text");
});

test("upload validation checks content even when the extension was renamed", async () => {
  const gif = await sharp({ create: { width: 240, height: 300, channels: 3, background: "#789b88" } }).gif().toBuffer();
  await assert.rejects(normalizeUpload(new File([new Uint8Array(gif)], "renamed.png", { type: "image/png" }), "signature"));

  const jpg = await sharp({ create: { width: 240, height: 300, channels: 3, background: "#789b88" } }).jpeg().toBuffer();
  const normalized = await normalizeUpload(new File([new Uint8Array(jpg)], "photo.jpg", { type: "image/jpeg" }), "photo");
  assert.equal((await sharp(normalized).metadata()).format, "jpeg");
});

test("registration numbers are canonicalized and preserve leading zeros", () => {
  const result = registrationDetails.parse({
    fullName: "  Sam Rivera  ",
    departmentId: "3fbc6430-41f2-4b38-9d3e-1e64ff522750",
    registrationNumber: "  stu-00042  ",
    revision: "0",
  });
  assert.equal(result.registrationNumber, "STU-00042");
  assert.equal(result.fullName, "Sam Rivera");
});
