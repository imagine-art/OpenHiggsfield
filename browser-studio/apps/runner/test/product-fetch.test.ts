import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isPrivateAddress, productPageURL } from '../src/product-fetch.ts';

test('accepts public secure pages and checks every redirect against the same constraints', () => {
  const page = productPageURL('https://store.example.org/first#headline');
  assert.equal(productPageURL('../sale', page).href, 'https://store.example.org/sale');
  for (const url of ['http://shop.example.org', 'https://127.1/', 'https://user@store.example.org/',
    'https://[::1]/', '//home.local', '//internal', '//localhost:22', '//shop.example.org:8000', 'file:///path']) {
    assert.throws(() => productPageURL(url, page));
  }
});
test('accepts only public DNS answers', () => {
  for (const address of ['10.0.1.5','100.64.0.1','172.21.1.1','192.168.1.1','169.254.0.1',
    '127.0.0.1', '::ffff:127.0.0.1', 'fc00::1','fe80::1','::','::1','2002:7f00:1::','64:ff9b::7f00:1']) {
    assert.equal(isPrivateAddress(address), true, address);
  }
  for (const address of ['1.1.1.1','2606:4700:4700::1111']) assert.equal(isPrivateAddress(address), false);
});
