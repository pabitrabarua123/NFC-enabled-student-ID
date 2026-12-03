import { requiredEnv } from "@/lib/env";
import { fulfillPayment, stripe } from "@/lib/payments";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const signature = request.headers.get("stripe-signature");
  if (!signature) return new Response("Missing signature", { status: 400 });

  let event;
  try {
    event = stripe().webhooks.constructEvent(await request.text(), signature, requiredEnv("STRIPE_WEBHOOK_SECRET"));
  } catch {
    return new Response("Invalid signature", { status: 400 });
  }

  if (event.type !== "checkout.session.completed" && event.type !== "checkout.session.async_payment_succeeded") {
    return new Response(null, { status: 204 });
  }
  if (!event.data.object.metadata?.paymentId) return new Response(null, { status: 204 });

  try {
    const session = await stripe().checkout.sessions.retrieve(event.data.object.id);
    if (session.payment_status !== "paid") return new Response(null, { status: 204 });
    if (!(await fulfillPayment(event.id, session))) {
      console.error("Student ID payment did not match a registration", event.id);
      return new Response("Payment could not be matched", { status: 422 });
    }
    return new Response(null, { status: 204 });
  } catch {
    console.error("Student ID payment webhook failed", event.id);
    return new Response("Payment processing failed", { status: 500 });
  }
}
