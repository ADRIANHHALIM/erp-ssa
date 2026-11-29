import { NextRequest, NextResponse } from 'next/server';
import { verifyWebhookSignature } from '@/lib/webhook';
import { callbackSchema, processVerifiedCallback } from '@/lib/n8nCallbackProcessor';

export async function POST(request: NextRequest) {
  const secret = process.env.WEBHOOK_HMAC_SECRET;
  if (!secret && process.env.NODE_ENV === 'production') {
    return NextResponse.json(
      { error: 'WEBHOOK_HMAC_SECRET is not configured' },
      { status: 500 }
    );
  }

  const rawBody = await request.text();
  const timestamp = request.headers.get('x-ssa-timestamp');
  const signature = request.headers.get('x-ssa-signature');

  const verification = verifyWebhookSignature(
    timestamp,
    rawBody,
    signature,
    secret || 'pt-ssa-local-dev-webhook-hmac-secret'
  );

  if (!verification.valid) {
    return NextResponse.json(
      { error: verification.reason || 'Invalid webhook signature' },
      { status: 401 }
    );
  }

  let jsonBody: unknown;
  try {
    jsonBody = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: 'Malformed JSON body' }, { status: 400 });
  }

  const parsed = callbackSchema.safeParse(jsonBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid callback payload', details: parsed.error.format() },
      { status: 400 }
    );
  }

  const outcome = await processVerifiedCallback(parsed.data);
  if (outcome.deduplicated) {
    return NextResponse.json({ status: 'ok', deduplicated: true });
  }

  return NextResponse.json({ status: 'ok', taskId: outcome.taskId }, { status: 201 });
}
