import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { appUrl } from "@/lib/env";

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams;
  const tokenHash = query.get("token_hash");
  const code = query.get("code");
  const type = query.get("type");
  const landingPage = query.get("redirect_to");
  const path = landingPage && URL.canParse(landingPage) ? new URL(landingPage).pathname : "";
  const studentSchool = /^\/s\/([a-z0-9-]{1,65})\/(register|reset)$/.exec(path)?.[1];
  const staffSchool = /^\/admin\/([a-z0-9-]{1,65})\/accept$/.exec(path)?.[1];

  const platform = path === "/platform/accept";
  const recoveryPath = platform ? "/platform/accept" : staffSchool ? `/admin/${staffSchool}/accept`
    : studentSchool && path.endsWith("/reset") ? `/s/${studentSchool}/reset` : null;

  if (code && !tokenHash && recoveryPath) {
    const { error } = await (await auth()).exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(appUrl(recoveryPath));
  }

  if (tokenHash && (staffSchool || platform) && (type === "invite" || type === "recovery")) {
    const { error } = await (await auth()).verifyOtp({ type, token_hash: tokenHash });
    if (!error) return NextResponse.redirect(appUrl(platform ? "/platform/accept" : `/admin/${staffSchool}/accept`));
  }

  if (tokenHash && studentSchool && (type === "email" || type === "recovery")) {
    const { error } = await (await auth()).verifyOtp({ type, token_hash: tokenHash });
    if (!error) return NextResponse.redirect(appUrl(`/s/${studentSchool}/${type === "recovery" ? "reset" : "register"}`));
  }
  const destination = platform ? "/platform/signin" : staffSchool ? `/admin/${staffSchool}/signin` : studentSchool ? `/s/${studentSchool}/signin` : "/";
  return NextResponse.redirect(appUrl(`${destination}?link=expired`));
}
