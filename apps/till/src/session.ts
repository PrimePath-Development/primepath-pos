// Connects the screen to the core and the store: reads lines against the product list and sells
// drafts on the till.

import { createCatalog, parseLine, Till } from '@pos/core';
import type { Catalog, LineResult, Product, SaleDraft, SaleEvent, SaleInput, SaleLineInput, Words } from '@pos/core';
import type { Customer, Store } from '@pos/storage';

export interface SessionSetup {
  tillNo: string;
  userId: string;
  words: Words;
  /** Makes IDs for new products and customers. Defaults to random UUIDs. */
  newId?: () => string;
}

/** Names match whatever their case, so "Aling Nena" and "aling nena" are the same customer. */
function nameKey(name: string): string {
  return name.trim().toLowerCase();
}

export class TillSession {
  readonly #till: Till;
  readonly #store: Store;
  readonly #words: Words;
  readonly #newId: () => string;
  #products: Product[];
  #catalog: Catalog;
  /** Customer IDs by name. Sales hold only the ID; the name stays in the customer list (T1). */
  readonly #customers: Map<string, string>;

  private constructor(till: Till, store: Store, setup: SessionSetup, products: Product[], customers: readonly Customer[]) {
    this.#till = till;
    this.#store = store;
    this.#words = setup.words;
    this.#newId = setup.newId ?? (() => crypto.randomUUID());
    this.#products = products;
    this.#catalog = createCatalog(products);
    this.#customers = new Map(customers.map((customer) => [nameKey(customer.name), customer.id]));
  }

  /** Opens the till over its store. The product list starts empty: the first sale needs nothing set up (N1). */
  static async open(store: Store, setup: SessionSetup): Promise<TillSession> {
    const till = await Till.open(store, { tillNo: setup.tillNo, userId: setup.userId });
    const [products, customers] = await Promise.all([store.readProducts(), store.readCustomers()]);
    return new TillSession(till, store, setup, [...products], customers);
  }

  get products(): readonly Product[] {
    return this.#products;
  }

  parse(line: string): LineResult {
    return parseLine(line, this.#catalog, this.#words);
  }

  /**
   * Sells a draft. New items and customers are saved first, so a saved sale never refers to one
   * the till doesn't have. They stay saved if the sale then fails, and trying again reuses them.
   */
  async sell(draft: SaleDraft): Promise<SaleEvent> {
    const lines = await this.#withProductIds(draft.lines);
    let payment: SaleInput['payment'];
    switch (draft.payment.kind) {
      case 'cash':
        payment =
          draft.payment.tenderedCentavos === null
            ? { kind: 'cash' }
            : { kind: 'cash', tenderedCentavos: draft.payment.tenderedCentavos };
        break;
      case 'ewallet':
        payment = { kind: 'ewallet', method: draft.payment.method };
        break;
      case 'credit':
        payment = { kind: 'credit', customerId: await this.#customerId(draft.payment.customerName) };
        break;
    }
    return this.#till.sell({ lines, payment });
  }

  /** Gives every line a product ID, adding items the product list doesn't have yet. */
  async #withProductIds(draftLines: SaleDraft['lines']): Promise<SaleLineInput[]> {
    // A draft read before an earlier try saved its new items still has no IDs for them.
    const known = new Map(this.#products.map((product) => [nameKey(product.name), product.id]));
    const added: Product[] = [];
    const lines = draftLines.map(({ totalCentavos: _total, ...line }) => {
      if (line.productId !== null) return line;
      let productId = known.get(nameKey(line.name));
      if (productId === undefined) {
        productId = this.#newId();
        known.set(nameKey(line.name), productId);
        added.push({ id: productId, name: line.name, priceCentavos: line.unitCentavos });
      }
      return { ...line, productId };
    });
    if (added.length > 0) {
      await this.#store.saveProducts(added);
      this.#products = [...this.#products, ...added];
      this.#catalog = createCatalog(this.#products);
    }
    return lines;
  }

  /** The customer's ID, adding them to the customer list the first time. */
  async #customerId(name: string): Promise<string> {
    const known = this.#customers.get(nameKey(name));
    if (known !== undefined) return known;
    const customer: Customer = { id: this.#newId(), name: name.trim() };
    await this.#store.saveCustomers([customer]);
    this.#customers.set(nameKey(name), customer.id);
    return customer.id;
  }
}
