type EmailSendResult = {
  messageId: string
}

type OutboundEmail = {
  from: string
  to: string
  subject: string
  text: string
  headers?: Record<string, string>
}

type Env = {
  EMAIL: {
    send(message: OutboundEmail): Promise<EmailSendResult>
  }
}

type SendCaseResult = {
  ok: boolean
  messageId?: string
  error?: unknown
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url)

    if (url.pathname === '/') {
      return json(
        {
          name: 'cf-email-issue',
          routes: {
            repro: '/repro?from=<sender>&to=<recipient>',
            send: '/send?from=<sender>&to=<recipient>&mode=none|headers',
          },
        },
        200,
      )
    }

    if (url.pathname === '/send') {
      const input = getInput(url)

      if (!input.ok) {
        return json({ ok: false, error: input.error }, 400)
      }

      const mode = url.searchParams.get('mode') === 'headers' ? 'headers' : 'none'
      const withHeaders = mode === 'headers'
      const result = await runSendCase(env, input.from, input.to, withHeaders)

      return json(
        {
          mode,
          from: input.from,
          to: input.to,
          ...result,
        },
        result.ok ? 200 : 500,
      )
    }

    if (url.pathname === '/repro') {
      const input = getInput(url)

      if (!input.ok) {
        return json({ ok: false, error: input.error }, 400)
      }

      const control = await runSendCase(env, input.from, input.to, false)
      const withHeaders = await runSendCase(env, input.from, input.to, true)

      return json(
        {
          from: input.from,
          to: input.to,
          control_without_headers: control,
          repro_with_headers: withHeaders,
        },
        control.ok && !withHeaders.ok ? 200 : 500,
      )
    }

    return json({ ok: false, error: 'Not found' }, 404)
  },
} satisfies ExportedHandler<Env>

async function runSendCase(env: Env, from: string, to: string, withHeaders: boolean): Promise<SendCaseResult> {
  const payload: OutboundEmail = {
    from,
    to,
    subject: withHeaders ? 'Cloudflare EMAIL.send headers repro' : 'Cloudflare EMAIL.send control',
    text: withHeaders
      ? 'This email is the failing repro case. It only differs by including headers.'
      : 'This email is the control case. No headers object is passed.',
  }

  if (withHeaders) {
    payload.headers = {
      'X-Clankr-Test': '1',
    }
  }

  try {
    const result = await env.EMAIL.send(payload)

    return {
      ok: true,
      messageId: result.messageId,
    }
  } catch (error) {
    return {
      ok: false,
      error: serializeError(error),
    }
  }
}

function getInput(url: URL):
  | { ok: true; from: string; to: string }
  | { ok: false; error: string } {
  const from = url.searchParams.get('from')?.trim()
  const to = url.searchParams.get('to')?.trim()

  if (!from) {
    return { ok: false, error: 'Missing query param: from' }
  }

  if (!to) {
    return { ok: false, error: 'Missing query param: to' }
  }

  return { ok: true, from, to }
}

function json(data: unknown, status: number): Response {
  return new Response(JSON.stringify(data, null, 2), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
    },
  })
}

function serializeError(error: unknown): unknown {
  if (error instanceof Error) {
    return {
      name: error.name,
      message: error.message,
      stack: error.stack,
      ...(hasCode(error) ? { code: error.code } : {}),
    }
  }

  if (error && typeof error === 'object') {
    return error
  }

  return {
    message: String(error),
  }
}

function hasCode(error: Error): error is Error & { code: string } {
  return 'code' in error && typeof (error as { code?: unknown }).code === 'string'
}
