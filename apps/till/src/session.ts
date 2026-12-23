// Connects the screen to the core: reads lines against the product list and sells drafts on the till.

import { createCatalog, parseLine, Till } from '@pos/core';
import type { Catalog, EventLog, LineResult, Product, SaleDraft, SaleEvent, SaleInput, Words } from '@pos/core';

export interface SessionSetup {
  tillNo: string;
  userId: string;
  words: Words;
  /** The product list to start with. Empty by default: the first sale needs nothing set up (N1). */
  products?: readonly Product[];
  /** Makes IDs for new products and customers. Defaults to random UUIDs. */
  newId?: () => string;
}

export class TillSession {
  readonly #till: Till;
  readonly #words: Words;
  readonly #newId: () => string;
  #products: Product[];
  #catalog: Catalog;
  /**
   * Customer IDs by lower-case name, kept in memory for now. Sales hold only the ID (T1).
   * The credit list in Phase 1 keeps names apart from the events, where they can be deleted.
   */
  readonly #customers = new Map<string, string>();

  private constructor(till: Till, setup: SessionSetup) {
    this.#till = till;
    this.#words = setup.words;
    this.#newId = setup.newId ?? (() => crypto.randomUUID());
    this.#products = [...(setup.products ?? [])];
    this.#catalog = createCatalog(this.#products);
  }

  static async open(log: EventLog, setup: SessionSetup): Promise<TillSession> {
    const till = await Till.open(log, { tillNo: setup.tillNo, userId: setup.userId });
    return new TillSession(till, setup);
  }

  get products(): readonly Product[] {
    return this.#products;
  }

  parse(line: string): LineResult {
    return parseLine(line, this.#catalog, this.#words);
  }

  /** Sells a draft. New items and customers are added only once the sale is saved. */
  async sell(draft: SaleDraft): Promise<SaleEvent> {
    const newProducts: Product[] = [];
    const lines = draft.lines.map(({ totalCentavos: _total, ...line }) => {
      if (line.productId !== null) return line;
      const product: Product = { id: this.#newId(), name: line.name, priceCentavos: line.unitCentavos };
      newProducts.push(product);
      return { ...line, productId: product.id };
    });

    let newCustomer: [string, string] | null = null;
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
      case 'credit': {
        const key = draft.payment.customerName.trim().toLowerCase();
        let customerId = this.#customers.get(key);
        if (customerId === undefined) {
          customerId = this.#newId();
          newCustomer = [key, customerId];
        }
        payment = { kind: 'credit', customerId };
        break;
      }
    }

    const sale = await this.#till.sell({ lines, payment });

    if (newProducts.length > 0) {
      this.#products = [...this.#products, ...newProducts];
      this.#catalog = createCatalog(this.#products);
    }
    if (newCustomer) this.#customers.set(...newCustomer);
    return sale;
  }
}
