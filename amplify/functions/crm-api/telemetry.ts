import { AsyncLocalStorage } from 'node:async_hooks';
import { SpanStatusCode, trace, type Attributes } from '@opentelemetry/api';
import { AsyncLocalStorageContextManager } from '@opentelemetry/context-async-hooks';
import { BasicTracerProvider, SimpleSpanProcessor, type ReadableSpan, type SpanExporter } from '@opentelemetry/sdk-trace-base';
import { context } from '@opentelemetry/api';

type Level = 'info' | 'warn' | 'error';
const request = new AsyncLocalStorage<{ requestId: string }>();
export const withRequest = <T>(requestId: string, fn: () => Promise<T>) => request.run({ requestId }, fn);

/** One JSON object per line, so CloudWatch can filter and chart any field. Never put names, phone numbers or tokens here. */
export function log(level: Level, msg: string, fields: Record<string, unknown> = {}) {
  process.stdout.write(`${JSON.stringify({ level, msg, at: new Date().toISOString(), ...request.getStore(), ...fields })}\n`);
}

const ms = ([s, ns]: [number, number]) => Math.round(s * 1e3 + ns / 1e6);
/** Writes OpenTelemetry spans to the log. Swap this class to send them to any other tracing tool. */
class LogExporter implements SpanExporter {
  export(spans: ReadableSpan[], done: Parameters<SpanExporter['export']>[1]) {
    for (const s of spans) {
      const { traceId, spanId } = s.spanContext();
      log('info', 'span', {
        span: s.name, traceId, spanId, parentSpanId: s.parentSpanContext?.spanId, ms: ms(s.duration),
        ok: s.status.code !== SpanStatusCode.ERROR, ...s.attributes,
      });
    }
    done({ code: 0 });
  }
  async shutdown() {}
}

context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
trace.setGlobalTracerProvider(new BasicTracerProvider({ spanProcessors: [new SimpleSpanProcessor(new LogExporter())] }));
const tracer = trace.getTracer('crm-api');

/** Times a piece of work. Spans started inside it become its children. */
export function traced<T>(name: string, attributes: Attributes, fn: () => Promise<T>): Promise<T> {
  return tracer.startActiveSpan(name, { attributes }, async (span) => {
    try { return await fn(); } catch (e) {
      span.setStatus({ code: SpanStatusCode.ERROR, message: (e as Error).name });
      throw e;
    } finally { span.end(); }
  });
}
