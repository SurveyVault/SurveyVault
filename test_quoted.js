const fetch = require('node-fetch');
async function testCashfree() {
  const response = await fetch('https://api.cashfree.com/pg/orders', {
    method: 'POST',
    headers: {
      'x-client-id': '"12930774796114f6be179a4a3a17703921"',
      'x-client-secret': '"cfsk_ma_prod_4068e1f2bfde3ecc5face1daed767856_d3a3532b"',
      'x-api-version': '2023-08-01',
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      order_amount: 500,
      order_currency: 'INR',
      order_id: 'order_' + Date.now(),
      customer_details: {
        customer_id: 'test_uid_123',
        customer_phone: '9999999999',
        customer_name: 'SurveyVault Client'
      }
    })
  });
  console.log(response.status, await response.json());
}
testCashfree();
