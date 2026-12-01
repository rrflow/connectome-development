//! A query value as the engine typed it, for views that show values as values:
//! the Query view's JSON, table and live results.
//!
//! The display text beside it (`RowView::values`) is for reading at a glance;
//! this is the value itself, with nothing cut. Integers travel as decimal
//! text, because the webview reads JSON numbers as doubles and an engine
//! integer can be wider than a double holds exactly.

use rrd_contract::QueryValue;
use serde::Serialize;
use std::collections::BTreeMap;

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(tag = "type", content = "value", rename_all = "snake_case")]
pub enum ValueView {
    Null,
    Bool(bool),
    Integer(String),
    Unsigned(String),
    Decimal(String),
    String(String),
    Digest(String),
    List(Vec<ValueView>),
    Map(BTreeMap<String, ValueView>),
}

impl From<&QueryValue> for ValueView {
    fn from(value: &QueryValue) -> Self {
        match value {
            QueryValue::Null => Self::Null,
            QueryValue::Bool(value) => Self::Bool(*value),
            QueryValue::Integer(value) => Self::Integer(value.to_string()),
            QueryValue::Unsigned(value) => Self::Unsigned(value.to_string()),
            QueryValue::Decimal(value) => Self::Decimal(value.clone()),
            QueryValue::String(value) => Self::String(value.clone()),
            QueryValue::Digest(value) => Self::Digest(value.clone()),
            QueryValue::List(items) => Self::List(items.iter().map(Self::from).collect()),
            QueryValue::Map(entries) => Self::Map(
                entries
                    .iter()
                    .map(|(key, item)| (key.clone(), Self::from(item)))
                    .collect(),
            ),
        }
    }
}

pub fn typed_properties(properties: &BTreeMap<String, QueryValue>) -> BTreeMap<String, ValueView> {
    properties
        .iter()
        .map(|(name, value)| (name.clone(), ValueView::from(value)))
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn every_kind_keeps_its_type_and_its_whole_value() {
        let long = "x".repeat(5_000);
        let value = QueryValue::Map(BTreeMap::from([
            ("absent".into(), QueryValue::Null),
            ("open".into(), QueryValue::Bool(true)),
            ("shift".into(), QueryValue::Integer(i64::MIN)),
            ("cursor".into(), QueryValue::Unsigned(u64::MAX)),
            ("ratio".into(), QueryValue::Decimal("0.125".into())),
            ("note".into(), QueryValue::String(long.clone())),
            ("sha".into(), QueryValue::Digest("ab".repeat(32))),
            (
                "path".into(),
                QueryValue::List(vec![
                    QueryValue::String("document:a".into()),
                    QueryValue::String("document:b".into()),
                ]),
            ),
        ]));
        let view = serde_json::to_value(ValueView::from(&value)).expect("serializes");
        assert_eq!(
            view,
            json!({
                "type": "map",
                "value": {
                    "absent": { "type": "null" },
                    "open": { "type": "bool", "value": true },
                    "shift": { "type": "integer", "value": "-9223372036854775808" },
                    "cursor": { "type": "unsigned", "value": "18446744073709551615" },
                    "ratio": { "type": "decimal", "value": "0.125" },
                    "note": { "type": "string", "value": long },
                    "sha": { "type": "digest", "value": "ab".repeat(32) },
                    "path": {
                        "type": "list",
                        "value": [
                            { "type": "string", "value": "document:a" },
                            { "type": "string", "value": "document:b" }
                        ]
                    }
                }
            })
        );
    }
}
