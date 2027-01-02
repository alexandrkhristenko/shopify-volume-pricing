use shopify_function::prelude::*;
use std::process;

pub mod cart_lines_discounts_generate_run;
pub mod tiers;

#[typegen("schema.graphql")]
pub mod schema {
    #[query(
        "src/cart_lines_discounts_generate_run.graphql",
        custom_scalar_overrides = {
            "Input.cart.buyerIdentity.purchasingCompany.company.metafield.jsonValue" => super::tiers::Tiers,
            "Input.shop.metafield.jsonValue" => super::tiers::Tiers,
            "Input.cart.lines.merchandise.product.metafield.jsonValue" => super::tiers::Tiers,
        }
    )]
    pub mod cart_lines_discounts_generate_run {}
}

fn main() {
    log!("Please invoke a named export.");
    process::abort();
}
