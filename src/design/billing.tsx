"use client";

/**
 * Billing controls for /billing, on our own page (no Stripe-hosted Checkout or portal). Card fields are
 * Stripe's Payment Element (an iframe: card numbers never touch our servers), styled from the design tokens.
 * Server work goes through POST /api/billing/action.
 */
import { Elements, PaymentElement, useElements, useStripe } from "@stripe/react-stripe-js";
import { loadStripe, type Appearance, type Stripe } from "@stripe/stripe-js";
import { CreditCard, Sparkles } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Button, Row, Stack, Text } from "./ui";

const stripes = new Map<string, Promise<Stripe | null>>();
const stripeFor = (key: string) => {
  if (!stripes.has(key)) stripes.set(key, loadStripe(key));
  return stripes.get(key)!;
};

async function act<T = { ok: true }>(action: string, extra: Record<string, string> = {}): Promise<T> {
  const r = await fetch("/api/billing/action", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, ...extra }) });
  const j = (await r.json().catch(() => ({}))) as T & { error?: string };
  if (!r.ok) throw new Error(j.error ?? "Billing failed. Try again.");
  return j;
}

/** Payment Element look from the design tokens (read at run time so it follows the theme). */
function useAppearance(): Appearance {
  return useMemo(() => {
    const css = typeof window === "undefined" ? null : getComputedStyle(document.documentElement);
    const v = (name: string, fallback: string) => css?.getPropertyValue(name).trim() || fallback;
    return {
      theme: "flat",
      variables: {
        colorPrimary: v("--accent", "#f0644b"),
        colorBackground: v("--well", "#f4f2ee"),
        colorText: v("--text", "#1d2330"),
        colorTextSecondary: v("--muted", "#6b7280"),
        colorDanger: v("--negative", "#d64545"),
        fontFamily: typeof window === "undefined" ? "system-ui, sans-serif" : getComputedStyle(document.body).fontFamily,
        borderRadius: "14px",
        spacingUnit: "4px",
      },
      rules: { ".Input": { border: `1px solid ${v("--line", "#e5e2dc")}` }, ".Label": { fontWeight: "500" } },
    };
  }, []);
}

/**
 * Subscribe (mode "subscribe": creates the subscription, then pays its first invoice) or replace the card
 * (mode "card": SetupIntent). The form loads only when asked, so opening the page creates nothing in Stripe.
 */
export function PaymentForm({ mode, publishableKey, priceLabel }: { mode: "subscribe" | "card"; publishableKey: string; priceLabel: string }) {
  const [secret, setSecret] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const router = useRouter();
  async function open() {
    setBusy(true);
    setError("");
    try {
      if (mode === "subscribe") {
        const r = await act<{ clientSecret?: string; already?: boolean }>("subscribe");
        if (r.already) return router.refresh();
        setSecret(r.clientSecret ?? null);
      } else setSecret((await act<{ clientSecret: string }>("card-setup")).clientSecret);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Billing failed. Try again.");
    } finally {
      setBusy(false);
    }
  }
  const appearance = useAppearance();
  if (!secret)
    return (
      <Stack gap={2}>
        <Row gap={2}>
          {busy ? (
            <Button variant={mode === "subscribe" ? "primary" : "secondary"} disabled="Loading">Loading…</Button>
          ) : mode === "subscribe" ? (
            <Button variant="primary" icon={Sparkles} onClick={open}>Upgrade · {priceLabel}</Button>
          ) : (
            <Button icon={CreditCard} onClick={open}>Update card</Button>
          )}
        </Row>
        {error && <Text size="small" tone="negative">{error}</Text>}
      </Stack>
    );
  return (
    <Elements stripe={stripeFor(publishableKey)} options={{ clientSecret: secret, appearance }}>
      <ConfirmForm mode={mode} priceLabel={priceLabel} onCancel={() => setSecret(null)} />
    </Elements>
  );
}

function ConfirmForm({ mode, priceLabel, onCancel }: { mode: "subscribe" | "card"; priceLabel: string; onCancel: () => void }) {
  const stripe = useStripe();
  const elements = useElements();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);
  async function submit() {
    if (!stripe || !elements) return;
    setBusy(true);
    setError("");
    const return_url = `${window.location.origin}/billing?${mode === "subscribe" ? "paid" : "card"}=1`;
    try {
      if (mode === "subscribe") {
        const r = await stripe.confirmPayment({ elements, confirmParams: { return_url }, redirect: "if_required" });
        if (r.error) throw new Error(r.error.message);
        await act("refresh");
      } else {
        const r = await stripe.confirmSetup({ elements, confirmParams: { return_url }, redirect: "if_required" });
        if (r.error) throw new Error(r.error.message);
        await act("card-use", { setupIntent: r.setupIntent.id });
      }
      onCancel();
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Payment failed. Try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Stack gap={3}>
      <PaymentElement onReady={() => setReady(true)} options={{ layout: "tabs" }} />
      <Row gap={2}>
        {busy || !ready ? (
          <Button variant="primary" disabled={busy ? "Processing" : "Loading"}>{busy ? "Processing…" : mode === "subscribe" ? `Pay ${priceLabel}` : "Save card"}</Button>
        ) : (
          <Button variant="primary" onClick={submit}>{mode === "subscribe" ? `Pay ${priceLabel}` : "Save card"}</Button>
        )}
        <Button variant="ghost" onClick={onCancel}>Cancel</Button>
      </Row>
      {error && <Text size="small" tone="negative">{error}</Text>}
    </Stack>
  );
}

/** Cancel at period end (with a confirm step) or resume. */
export function CancelControl({ cancelAtEnd, endLabel }: { cancelAtEnd: boolean; endLabel: string }) {
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const router = useRouter();
  async function run(action: "cancel" | "resume") {
    setBusy(true);
    setError("");
    try {
      await act(action);
      setConfirm(false);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Billing failed. Try again.");
    } finally {
      setBusy(false);
    }
  }
  if (busy) return <Button disabled="Working">Working…</Button>;
  if (cancelAtEnd)
    return (
      <Stack gap={2}>
        <Row gap={2}>
          <Button variant="primary" onClick={() => run("resume")}>Keep Pro</Button>
        </Row>
        {error && <Text size="small" tone="negative">{error}</Text>}
      </Stack>
    );
  return (
    <Stack gap={2}>
      {confirm ? (
        <>
          <Text size="small">Pro stays on until {endLabel}, then no more charges.</Text>
          <Row gap={2}>
            <Button onClick={() => run("cancel")}>Cancel subscription</Button>
            <Button variant="primary" onClick={() => setConfirm(false)}>Keep Pro</Button>
          </Row>
        </>
      ) : (
        <Row gap={2}>
          <Button variant="ghost" onClick={() => setConfirm(true)}>Cancel subscription</Button>
        </Row>
      )}
      {error && <Text size="small" tone="negative">{error}</Text>}
    </Stack>
  );
}

/** After a redirect back from a bank check (3-D Secure): pull the subscription once, then re-render. */
export function BillingRefresh() {
  const router = useRouter();
  useEffect(() => {
    act("refresh")
      .catch(() => null)
      .finally(() => router.replace("/billing"));
  }, [router]);
  return null;
}
