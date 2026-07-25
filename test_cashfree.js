const fetch = require('node-fetch'); // use built-in fetch if node 18+, but let's write a plain node script
async function testCashfree() {
  const appId = "TEST11087924b0c6eb08a25c959a6e1b42978011";
  const secretKey = "cfsk_ma_test_8e2905a6941a532b2a10636e54685139_e863aa90";
  const baseUrl = 'https://sandbox.cashfree.com/pg';

  const orderId = `order_${Date.now()}`;
  const response = await fetch(`${baseUrl}/orders`, {
    method: 'POST',
    headers: {
      'x-client-id': appId,
      'x-client-secret': secretKey,
      'x-api-version': '2023-08-01',
      'Content-Type': 'application/json',
      'Accept': 'application/json'
    },
    body: JSON.stringify({
      order_amount: 500,
      order_currency: 'INR',
      order_id: orderId,
      customer_details: {
        customer_id: 'test_uid_123',
        customer_phone: '9999999999',
        customer_name: 'SurveyVault Client'
      },
      order_meta: {
        return_url: 'https://thesurveyvault.com/payment-status?order_id={order_id}',
        payment_methods: 'cc,dc,ccc,nb,upi'
      },
      order_note: 'vault_topup'
    })
  });
  const result = await response.json();
  console.log(response.status, result);
}
testCashfree();






