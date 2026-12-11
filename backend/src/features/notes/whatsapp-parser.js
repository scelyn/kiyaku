/**
 * Parse raw WhatsApp order text into structured menu items using Regex rules.
 * Designed as a deterministic, zero-cost preview before saving an order note.
 *
 * @param {string} rawText
 * @param {Array<{ id: string, name: string, category: string, sellingPrice: number }>} catalog
 */
export function parseWhatsappOrder(rawText, catalog) {
  const lines = rawText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  let customerName = null;
  const items = [];
  const unmatchedLines = [];

  const mainProducts = catalog.filter((p) => p.category !== 'topping');
  const toppingsCatalog = catalog.filter((p) => p.category === 'topping');

  for (const line of lines) {
    const nameMatch = line.match(/^(?:nama|atas nama|pemesan)\s*:\s*(.+)$/i);
    if (nameMatch) {
      customerName = nameMatch[1].trim();
      continue;
    }

    if (/^(?:halo|permisi|mau pesan|order|pesanan)\b/i.test(line) && !/\d/.test(line)) {
      continue;
    }

    let working = line.replace(/^(?:[-*•]+|\d+[.)])\s*/, '').trim();
    let quantity = 1;

    const leadingQtyMatch = working.match(/^(\d+)\s*[x×]?\s+(.+)$/i);
    if (leadingQtyMatch) {
      quantity = Number.parseInt(leadingQtyMatch[1], 10);
      working = leadingQtyMatch[2].trim();
    } else {
      const trailingQtyMatch = working.match(/^(.+?)\s+(\d+)\s*[x×]$/i);
      if (trailingQtyMatch) {
        quantity = Number.parseInt(trailingQtyMatch[2], 10);
        working = trailingQtyMatch[1].trim();
      }
    }

    let spiceLevel = null;
    const levelMatch = working.match(/\b(?:level|lv|lvl)\s*(\d+|sedang|pedas|normal|tidak pedas)\b/i);
    if (levelMatch) {
      spiceLevel = `Level ${levelMatch[1]}`;
      working = working.replace(levelMatch[0], ' ').trim();
    }

    const matchedToppings = [];
    let toppingsSegment = '';

    const plusSplit = working.split(/\s*(?:\+|topping|tambah)\s*/i);
    if (plusSplit.length > 1) {
      working = plusSplit[0].trim();
      toppingsSegment = plusSplit.slice(1).join(', ');
    } else {
      const parenMatch = working.match(/\(([^)]+)\)/);
      if (parenMatch) {
        toppingsSegment = parenMatch[1];
        working = working.replace(parenMatch[0], ' ').trim();
      }
    }

    if (toppingsSegment) {
      const rawToppings = toppingsSegment
        .split(/[,&]|\bdan\b/i)
        .map((t) => t.trim().toLowerCase())
        .filter(Boolean);

      for (const rawTop of rawToppings) {
        const foundTopping = toppingsCatalog.find((t) => {
          const cleanName = t.name.toLowerCase().replace(/^topping\s+/i, '');
          return cleanName === rawTop || t.name.toLowerCase() === rawTop || cleanName.includes(rawTop);
        });
        if (foundTopping) {
          matchedToppings.push({
            id: foundTopping.id,
            name: foundTopping.name,
            sellingPrice: foundTopping.sellingPrice,
          });
        }
      }
    }

    const normalizedProductText = working.toLowerCase().replace(/\s+/g, ' ').trim();
    const matchedProduct = mainProducts.find(
      (p) =>
        normalizedProductText.includes(p.name.toLowerCase()) ||
        p.name.toLowerCase().includes(normalizedProductText)
    );

    if (!matchedProduct || quantity <= 0) {
      unmatchedLines.push(line);
      continue;
    }

    const unitToppingTotal = matchedToppings.reduce((sum, t) => sum + t.sellingPrice, 0);
    const estimatedSubtotal = (matchedProduct.sellingPrice + unitToppingTotal) * quantity;

    items.push({
      productId: matchedProduct.id,
      productName: matchedProduct.name,
      quantity,
      spiceLevel,
      toppings: matchedToppings.map((t) => ({ id: t.id, name: t.name })),
      estimatedSubtotal,
    });
  }

  return { customerName, items, unmatchedLines };
}
