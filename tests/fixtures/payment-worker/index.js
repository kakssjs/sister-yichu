import { paymentForm, queryOrder, verifyNotify } from '../../../server/alipay.mjs';

// Local regression fixture. Only synthetic keys supplied by the test runner.
export async function onRequest({ request, env }) {
  const fixture = JSON.parse(env.TEST_FIXTURES)[new URL(request.url).searchParams.get('case')];
  try {
    const html = paymentForm(fixture.settings, { id: 'WFcrypto', plan: 'month', amount_fen: 1000 }, 'https://example.test');
    const query = await queryOrder(fixture.settings, 'WFcrypto', async () => new Response(fixture.queryResponse));
    const notifyValid = await verifyNotify(fixture.notification, fixture.settings);
    return Response.json({ html, query, notifyValid });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}
