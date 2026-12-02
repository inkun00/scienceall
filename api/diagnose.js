import { units } from '../app/content/index.js';
import { apiJson } from '../server/api-json.mjs';
import { diagnose, prepareEvidence } from '../server/diagnose.mjs';

const bodyLimit = 12_000;
let activeRequests = 0;

async function readBody(request) {
  if (Number(request.headers.get('content-length')) > bodyLimit) return { status: 413 };
  const chunks = [];
  let length = 0;
  for await (const chunk of request.body ?? []) {
    length += chunk.byteLength;
    if (length > bodyLimit) return { status: 413 };
    chunks.push(chunk);
  }
  try {
    return { data: JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks))) };
  } catch {
    return { status: 400 };
  }
}

export default {
  async fetch(request) {
    if (request.method !== 'POST') return apiJson(405, { error: 'POST 요청을 사용해 주세요.' }, { Allow: 'POST' });
    const apiKey = process.env.OPENAI_API_KEY?.trim();
    if (!apiKey) return apiJson(503, { error: 'GPT 분석에 아직 연결되지 않았어요.' });
    if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
      return apiJson(415, { error: '응답 형식을 확인해 주세요.' });
    }
    const body = await readBody(request);
    if (body.status === 413) return apiJson(413, { error: '설명이 너무 길어요. 짧게 줄여 주세요.' });
    if (body.status) return apiJson(400, { error: '응답을 읽을 수 없어요. 다시 제출해 주세요.' });
    const evidence = prepareEvidence(body.data, units);
    if (!evidence) return apiJson(400, { error: '문항과 답을 확인한 뒤 다시 제출해 주세요.' });
    if (activeRequests >= 16) return apiJson(429, { error: '분석 요청이 많아요. 잠시 뒤 다시 시도해 주세요.' });
    activeRequests += 1;
    try {
      const model = process.env.OPENAI_MODEL?.trim() || 'gpt-4.1-mini';
      const signal = AbortSignal.any([request.signal, AbortSignal.timeout(25_000)]);
      const result = await diagnose(evidence, { apiKey, model, signal });
      if (result) return apiJson(200, result);
      return apiJson(502, { error: '이번 분석을 마치지 못했어요. 잠시 뒤 다시 시도해 주세요.' });
    } catch {
      return apiJson(502, { error: '분석에 연결할 수 없어요. 잠시 뒤 다시 시도해 주세요.' });
    } finally {
      activeRequests -= 1;
    }
  },
};
