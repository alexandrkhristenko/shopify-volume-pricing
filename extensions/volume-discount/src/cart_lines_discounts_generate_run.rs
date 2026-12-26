use super::schema;
use shopify_function::prelude::*;
use shopify_function::Result;
use std::collections::BTreeMap;

use schema::cart_lines_discounts_generate_run::input::cart::lines::Merchandise;

// Fixed tier for the first check on the demo store. Tiers will come from metafields.
const MIN_QUANTITY: i32 = 10;
const PERCENTAGE: f64 = 10.0;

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

    // Quantity counts across all variants of one product.
    let mut quantities: BTreeMap<&str, i32> = BTreeMap::new();
    let mut lines: Vec<(&str, &str)> = vec![];
    for line in input.cart().lines().iter() {
        let product_id = match line.merchandise() {
            Merchandise::ProductVariant(variant) => variant.product().id().as_str(),
            _ => continue,
        };
        *quantities.entry(product_id).or_insert(0) += *line.quantity();
        lines.push((product_id, line.id().as_str()));
    }

    // One candidate holds every line of the tier: this keeps the output small on large carts.
    let targets: Vec<schema::ProductDiscountCandidateTarget> = lines
        .into_iter()
        .filter(|(product_id, _)| quantities[product_id] >= MIN_QUANTITY)
        .map(|(_, line_id)| {
            schema::ProductDiscountCandidateTarget::CartLine(schema::CartLineTarget {
                id: line_id.to_string(),
                quantity: None,
            })
        })
        .collect();

    if targets.is_empty() {
        return Ok(schema::CartLinesDiscountsGenerateRunResult { operations: vec![] });
    }

    Ok(schema::CartLinesDiscountsGenerateRunResult {
        operations: vec![schema::CartOperation::ProductDiscountsAdd(
            schema::ProductDiscountsAddOperation {
                selection_strategy: schema::ProductDiscountSelectionStrategy::All,
                candidates: vec![schema::ProductDiscountCandidate {
                    targets,
                    message: Some(format!("{PERCENTAGE}% volume discount")),
                    value: schema::ProductDiscountCandidateValue::Percentage(schema::Percentage {
                        value: Decimal(PERCENTAGE),
                    }),
                    associated_discount_code: None,
                    prerequisites: None,
                }],
            },
        )],
    })
}
