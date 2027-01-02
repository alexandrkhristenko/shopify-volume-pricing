use shopify_function::wasm_api::{
    read::{Deserialize, Error},
    InternedStringId, Value,
};

const MAX_TIERS: usize = 10;

#[derive(Clone, Copy)]
pub struct Tier {
    min: i32,
    pub pct: f64,
}

/// Tiers from a metafield. One invalid tier makes the whole list invalid, which is `None`.
/// An invalid list gives no discount: a wrong setting must never break the cart.
pub struct Tiers(Option<Vec<Tier>>);

// Read directly from the input: building a generic JSON tree for every product
// exceeds the instruction limit on large carts.
impl Deserialize for Tiers {
    fn deserialize(value: &Value) -> Result<Self, Error> {
        Ok(Self(parse(value)))
    }
}

fn parse(value: &Value) -> Option<Vec<Tier>> {
    let len = value.array_len().filter(|len| *len <= MAX_TIERS)?;
    // Reading properties by interned key is cheaper than by string.
    let min_key = value.intern_utf8_str("min");
    let pct_key = value.intern_utf8_str("pct");
    let mut tiers: Vec<Tier> = Vec::with_capacity(len);
    for index in 0..len {
        let tier = parse_tier(&value.get_at_index(index), min_key, pct_key)?;
        if tiers.iter().any(|other| other.min == tier.min) {
            return None;
        }
        tiers.push(tier);
    }
    Some(tiers)
}

fn parse_tier(value: &Value, min_key: InternedStringId, pct_key: InternedStringId) -> Option<Tier> {
    if !value.is_obj() {
        return None;
    }
    let min = value.get_interned_obj_prop(min_key).as_number()?;
    let pct = value.get_interned_obj_prop(pct_key).as_number()?;
    let min_is_valid = min.fract() == 0.0 && min >= 2.0 && min <= f64::from(i32::MAX);
    let pct_is_valid = pct > 0.0 && pct <= 100.0;
    (min_is_valid && pct_is_valid).then_some(Tier {
        min: min as i32,
        pct,
    })
}

impl Tiers {
    /// A valid list without tiers turns the discount off.
    pub fn is_off(&self) -> bool {
        self.0.as_ref().is_some_and(Vec::is_empty)
    }

    /// The tier with the highest minimum that the quantity reaches.
    pub fn active(&self, quantity: i32) -> Option<Tier> {
        self.0
            .iter()
            .flatten()
            .filter(|tier| tier.min <= quantity)
            .max_by_key(|tier| tier.min)
            .copied()
    }
}
