use super::schema;
use super::tiers::Tiers;
use shopify_function::prelude::*;
use shopify_function::Result;
use std::collections::HashMap;

use schema::cart_lines_discounts_generate_run::input::cart::lines::Merchandise;

/// The text that the buyer sees next to the discount.
fn message(pct: f64, language: &str) -> String {
    let with_comma = || pct.to_string().replace('.', ",");
    match language {
        "PL" => format!("Rabat ilościowy {}%", with_comma()),
        "DE" => format!("{} % Mengenrabatt", with_comma()),
        _ => format!("{pct}% volume discount"),
    }
}

struct ProductGroup<'a> {
    tiers: Option<&'a Tiers>,
    quantity: i32,
    line_ids: Vec<&'a str>,
}

#[shopify_function]
fn cart_lines_discounts_generate_run(
    input: schema::cart_lines_discounts_generate_run::Input,
) -> Result<schema::CartLinesDiscountsGenerateRunResult> {
    if !input
        .discount()
        .discount_classes()
        .contains(&schema::DiscountClass::Product)
    {
        return Ok(schema::CartLinesDiscountsGenerateRunResult { operations: vec![] });
    }

    let language = input.localization().language().iso_code();
    let default_tiers = input.shop().metafield().map(|m| m.json_value());
    let company_tiers = input
        .cart()
        .buyer_identity()
        .and_then(|buyer| buyer.purchasing_company())
        .and_then(|purchasing| purchasing.company().metafield())
        .map(|m| m.json_value());

    // Quantity counts across all variants of one product. The list keeps cart order,
    // the map finds a product without comparing it to every other one.
    let mut groups: Vec<ProductGroup> = vec![];
    let mut group_index: HashMap<&str, usize> = HashMap::new();
    for line in input.cart().lines().iter() {
        let product = match line.merchandise() {
            Merchandise::ProductVariant(variant) => variant.product(),
            _ => continue,
        };
        if *product.is_gift_card() {
            continue;
        }
        let index = *group_index.entry(product.id().as_str()).or_insert_with(|| {
            let product_tiers = product.metafield().map(|m| m.json_value());
            groups.push(ProductGroup {
                // The first list that exists applies, even when it is empty or invalid.
                // A product with the discount turned off stays off for companies too.
                tiers: product_tiers
                    .filter(|tiers| tiers.is_off())
                    .or(company_tiers)
                    .or(product_tiers)
                    .or(default_tiers),
                quantity: 0,
                line_ids: vec![],
            });
            groups.len() - 1
        });
        let group = &mut groups[index];
        group.quantity = group.quantity.saturating_add(*line.quantity());
        group.line_ids.push(line.id().as_str());
    }

    // One candidate per percentage keeps the output small on large carts.
    let mut discounts: Vec<(f64, Vec<&str>)> = vec![];
    for group in groups {
        let Some(tier) = group.tiers.and_then(|tiers| tiers.active(group.quantity)) else {
            continue;
        };
        match discounts.iter_mut().find(|(pct, _)| *pct == tier.pct) {
            Some((_, line_ids)) => line_ids.extend(group.line_ids),
            None => discounts.push((tier.pct, group.line_ids)),
        }
    }

    if discounts.is_empty() {
        return Ok(schema::CartLinesDiscountsGenerateRunResult { operations: vec![] });
    }

    let candidates = discounts
        .into_iter()
        .map(|(pct, line_ids)| schema::ProductDiscountCandidate {
            targets: line_ids
                .into_iter()
                .map(|id| {
                    schema::ProductDiscountCandidateTarget::CartLine(schema::CartLineTarget {
                        id: id.to_string(),
                        quantity: None,
                    })
                })
                .collect(),
            message: Some(message(pct, language)),
            value: schema::ProductDiscountCandidateValue::Percentage(schema::Percentage {
                value: Decimal(pct),
            }),
            associated_discount_code: None,
            prerequisites: None,
        })
        .collect();

    Ok(schema::CartLinesDiscountsGenerateRunResult {
        operations: vec![schema::CartOperation::ProductDiscountsAdd(
            schema::ProductDiscountsAddOperation {
                selection_strategy: schema::ProductDiscountSelectionStrategy::All,
                candidates,
            },
        )],
    })
}
