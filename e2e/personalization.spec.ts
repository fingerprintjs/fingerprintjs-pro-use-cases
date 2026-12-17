import { expect, test } from '@playwright/test';
import { blockGoogleTagManager, resetScenarios, scrollToView } from './e2eTestUtils';
import { TEST_IDS } from '../src/client/testIDs';

const CART_ID = TEST_IDS.common.cart;
const PERS_ID = TEST_IDS.personalization;
const PERSISTENCE_TIMEOUT = 15_000;

test.beforeEach(async ({ page }) => {
  await blockGoogleTagManager(page);
  await page.goto('/personalization');
  await page.getByText('Okay, I understand').click();
  await resetScenarios(page);
});

test.describe('Personalization', () => {
  test('shows an error instead of confirming a rejected cart addition', async ({ page }) => {
    await page.route('**/personalization/api/cart/add-item', (route) =>
      route.fulfill({ status: 403, json: { severity: 'error', message: 'Visitor ID not found.' } }),
    );

    await page.getByTestId(PERS_ID.coffeeProduct).first().getByTestId(PERS_ID.addToCart).click();

    await expect(page.getByText('Could not add the product to your cart. Please try again.')).toBeVisible();
    await expect(page.getByText('Product added to cart!', { exact: false })).toHaveCount(0);
    await expect(page.getByTestId(CART_ID.cartItem)).toHaveCount(0);
  });

  test('should add and remove items from cart', async ({ page }) => {
    const products = page.getByTestId(PERS_ID.coffeeProduct);
    const cartItems = page.getByTestId(CART_ID.cartItem);
    const getSubTotal = async () => {
      const subTotal =
        (await page.getByTestId(CART_ID.cartSubTotal).getAttribute('data-test-value')) ?? 'Subtotal not found';
      return parseFloat(subTotal);
    };

    const product = products.nth(0);
    const productPrice = parseFloat(
      (await product.getByTestId(PERS_ID.coffeeProductPrice).getAttribute('data-price')) ?? 'Product price not found',
    );
    await product.getByTestId(PERS_ID.addToCart).click();
    const cartItem = cartItems.first();

    const cartItemName = (await cartItem.getByTestId(CART_ID.cartItemName).textContent()) ?? 'Cart item name not found';
    const productName =
      (await product.getByTestId(PERS_ID.coffeeProductName).textContent()) ?? 'Product name not found';
    expect(cartItemName).toBe(productName);

    const subTotal = await getSubTotal();
    expect(subTotal).toBe(productPrice);

    await cartItem.getByTestId(CART_ID.cartItemPlusOne).click();
    await expect(cartItem.getByTestId(CART_ID.cartItemCount)).toHaveText('02', { timeout: PERSISTENCE_TIMEOUT });
    const subTotal2 = await getSubTotal();
    expect(subTotal2).toBe(productPrice * 2);

    await cartItem.getByTestId(CART_ID.cartItemMinusOne).click();
    await expect(cartItem.getByTestId(CART_ID.cartItemCount)).toHaveText('01');
    const subTotal3 = await getSubTotal();
    expect(subTotal3).toBe(productPrice);

    await cartItem.getByTestId(CART_ID.cartItemMinusOne).click();
    await expect(cartItems).toHaveCount(0);
  });

  test('should remember cart contents after reloading page', async ({ page }) => {
    const products = page.getByTestId(PERS_ID.coffeeProduct);
    const cartItems = page.getByTestId(CART_ID.cartItem);

    const product = products.nth(0);
    const cartItem = cartItems.first();

    await product.getByTestId(PERS_ID.addToCart).click();
    await cartItem.getByTestId(CART_ID.cartItemPlusOne).click();
    // Confirm the request was successful before reloading the page
    await expect(cartItem.getByTestId(CART_ID.cartItemCount)).toHaveText('02', { timeout: PERSISTENCE_TIMEOUT });

    await page.reload();

    await expect(cartItems).toHaveCount(1, { timeout: PERSISTENCE_TIMEOUT });
    await expect(cartItem.getByTestId(CART_ID.cartItemCount)).toHaveText('02', { timeout: PERSISTENCE_TIMEOUT });
  });

  test('should filter products and remember search history', async ({ page }) => {
    const SEARCH_TERM = 'Decaf coffee';
    const search = page.getByTestId(PERS_ID.search);
    await scrollToView(search);
    await search.fill(SEARCH_TERM);

    const searchHistory = page.getByTestId(PERS_ID.searchHistoryItem);
    const products = page.getByTestId(PERS_ID.coffeeProduct);

    await expect(products).toHaveCount(1);
    await expect(products.first()).toContainText(SEARCH_TERM);
    await expect(searchHistory).toHaveCount(1, { timeout: PERSISTENCE_TIMEOUT });

    await page.reload();
    await expect(searchHistory).toHaveCount(1, { timeout: PERSISTENCE_TIMEOUT });
    await searchHistory.first().click();

    await expect(products).toHaveCount(1);
    await expect(products.first()).toContainText(SEARCH_TERM);
  });
});
