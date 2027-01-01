# Cart, coupons and final budget

The desktop dashboard opens a temporary Chrome session for review. The paired gateway cannot start it or send checkout commands. Finish the search first. A store block must be resolved before continuing. Never send account details, verification screenshots or payment information to a code finder.

## Review the quote

Enter the postal code when starting the quote. Complete any CAPTCHA manually on the PC and resume once the page has returned. If the store cannot confirm a unique destination, check it in the shipping panel before using a delivered estimate. Stop on a refusal.

Review each unresolved line. Confirm the exact variant, pack size and quantity before comparing sellers. Saved estimates on this PC cover up to 20 snapshots. Compare the same part list, quantities, assembly and country. Check the delivery address separately because snapshots omit postal codes. Listing estimates cannot establish combined shipping.

## Simulate a quote locally

On Windows R6 and paired phones, **Simulate checkout locally** uses merchandise plus shipping, taxes and extras, less a discount. Amounts are in BRL for the whole order. Enter zero only for a known zero charge. Blank shipping and tax reuse current estimates where every part has evidence. A missing charge or missing part price leaves the simulation pending. The estimate can include provisional quantities. Combined shipping can differ from the sum of individual listings. Edits stay on the page, are excluded from the export and never contact the store.

**Cart, coupons & final budget** opens a separate assisted workflow on the PC. An addition changes your actual AliExpress cart. Closing the session cannot undo a change. Skip this workflow for a read-only test.

## Check public offers without a cart

Only when normal access is available and permitted, run `"start DIYexpress.cmd" --check-offers` from Command Prompt. This explicit, separate check reads up to two public WH148 listings from the local catalog. One or two numeric catalog IDs may also be supplied. It creates a fresh browser context without an account, does not choose variants, enter an address or submit forms, and does not write quote history. It restricts requests to the intended product documents and static resources. Listings requiring additional requests may remain pending. The test stops on a refusal, a verification prompt or missing price. Never retry an access denial until access is legitimately restored.

The JSON report uses integer BRL cents. `listingCents` is a display observation. `packCents` requires selected-variant and quantity evidence. Delivery information requires a confirmed Brazil and BRL summary. A null value is unknown. Verify the selected variant before using any observation. Exit code 2 means the check was incomplete. Share only the report if needed, never login or pairing information.

## Review the cart

1. Choose an equipment or kit, the assembly, country, optional postal code and a BRL budget. Select **Find parts & quote**. A quote is an estimate. A blank budget means no cap. Zero is a real cap.
2. Resolve missing offers and verify the exact variant and package. In the results, open **Cart, coupons & final budget**. A complete selection of listing IDs, variants and pack prices enables **Open & sign in**. If the initial estimate exceeds the kit cap, you can review a complete pre-discount selection without changing the cap. Individual price limits still apply.
3. Log in yourself in the new Chrome window. Solve verification requests yourself. Check for existing items first. Select a line, choose **Open item**, then select the exact SKU in Chrome. Use **Confirm addition** only for an item you want added. One click is allowed for a matching SKU, one pack and a matching visible price. Check the result in the store. Add repeated packs or ambiguous listings manually. DIYexpress never removes anything.
4. Choose **View cart** and select only the planned items. Confirm quantities and delivery destination. **Review order** can open a recognized Checkout control on the cart page. If the control is unavailable, navigate to order review manually in that same tab. Stop before buying or paying.

## Optional coupon list

Choose **Copy prompt** to ask an external assistant of your choice to research active codes. DIYexpress copies a short request with the country and known merchandise subtotal. It never contacts that assistant. You can also source codes yourself. Paste the plain reply or load a UTF-8 TXT file, one code per line. For example, these are fictional test codes.

```text
EXAMPLE10
EXAMPLE20
```

Use letters, digits, underscores and hyphens. Omit headings, commas, Markdown and commentary. The list is bounded to 64 characters per code and 4,096 characters of text, with a maximum of 20 distinct codes per checkout session; duplicates do not consume additional attempts. An oversized or invalid list is refused before any coupon action. Open the store's coupon field, leave it empty, then choose **Test list**. Each distinct code is attempted in order when the previous result is clear and the field is still editable. Before the first attempt, the complete visible BRL subtotal, shipping, tax, discount (if needed) and total must reconcile; incomplete evidence leaves the code untouched. During comparison, a changed subtotal, shipping or tax basis, missing charge or inconsistent total leaves the result pending even if a success banner appears. The field and its nearby native Apply button must be visible and remain the same controls from before typing until the click. The button may become enabled as you type. A replaced control, a changed amount while typing or an unsafe form stops the attempt. Transparent, inert or repeated messages cannot prove a new result. A same-price replacement needs a new, unambiguous visible success message. If interrupted, check the code and amounts manually before continuing.

Testing can change the active discount. It does not remove an existing coupon. If the site locks the field, requires manual verification, returns a denial or shows an ambiguous result, testing stops. Never retry a block. After legitimate verification, check the current coupon and resume with the remaining codes. If any displayed amount changes between attempts, the next code stays untouched. Questions and negated success notices do not establish a discount. The history retains past attempts, but the lowest observed total is only ranked for a reconciled current summary with the same subtotal, shipping and tax. Identical amounts cannot prove the same item identity. The lowest recorded total may differ from the active one. Check the active code yourself.

## Check the final amount

Select **Read final total** after checking the basket and destination. In R6, a change to the planned items requires a new review session. A subtotal that differs from the quoted packs prevents a decision and coupon testing. When the page exposes structured item, SKU or quantity data, R6 checks the visible lines for conflicts even if the subtotal matches. Verify any missing details yourself. The summary must be stable across readings. R6 recognizes separate Brazilian import duty and ICMS and avoids adding them to an inclusive tax total. Check the difference between quoted and checkout shipping before deciding. A reconciled result is shown separately as **Last checkout reading** and included in CSV for the current quote until you close the session, start another action or change the quote. The active BRL order total must reconcile with merchandise plus shipping and tax less the discount shown by the store. A missing discount row can only reconcile if no savings are needed to explain the total. Conditional or installment text in the enclosing visible row (including nested blocks) leaves that amount unresolved; do not treat a promotion such as “free shipping over BRL 50” as an unconditional zero. Missing shipping or tax, a changing total, another currency or inconsistent amounts leave the decision pending. The comparison adds any separately configured extras once. The store's discount is never subtracted twice.

For example, BRL 240 + 15 shipping + 5 tax − 10 applied discount = **BRL 250**. That fits a BRL 250 cap exactly. One additional cent exceeds it. This example uses simulated prices.

Choose **Close session** to discard the temporary profile and in-memory results. The real store cart may retain authorized changes. Use the same desktop tab throughout review. No order submission or payment is automated.
