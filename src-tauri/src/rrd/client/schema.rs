//! The schema in force, read as rows through the engine's own description of
//! it: `FROM schema:table`, `schema:domain` and `schema:category`. The engine
//! parses its catalogue; this client never does, so no grammar of the
//! engine's is linked here.

use super::*;
use serde_json::{json, Map, Value};

impl NativeRrdClient {
    /// The whole schema the engine read, as the client's views use it: every
    /// table with its properties, domain and tags, and the registry's
    /// migration, domains and categories. Only catalogue metadata crosses.
    pub async fn schema_view(&self) -> Result<Value, RrdError> {
        let snapshot = self.schema().await?;
        let Some(text) = snapshot.schema.as_ref() else {
            return Ok(json!({"known_at_cursor": snapshot.known_at_cursor,
                "read_manifest_sha256": snapshot.read_manifest_sha256,
                "schema_revision": null, "migration": null, "statements": null,
                "domains": {}, "categories": {}, "tables": []}));
        };
        let [tables, domains, categories] = self.schema_sections(snapshot.known_at_cursor).await?;
        let tables = tables
            .into_iter()
            .map(|mut row| {
                // The engine's `properties` is every field the table declares,
                // whichever definition holds it. They are the table's own only
                // when no definition of a model does.
                let declared = take(&mut row, "properties");
                let own = ["record", "relation", "event"]
                    .iter()
                    .all(|definition| row.get(*definition).is_none_or(Value::is_null));
                json!({"name": take(&mut row, "table"), "model": take(&mut row, "model"),
                "mode": take(&mut row, "mode"),
                "properties": {"table": if own { declared } else { json!({}) },
                    "record": take(&mut row, "record"),
                    "relation": take(&mut row, "relation"),
                    "event": take(&mut row, "event")},
                "additional_properties": take(&mut row, "open"),
                "domain": take(&mut row, "domain"), "tags": take(&mut row, "tags")})
            })
            .collect::<Vec<_>>();
        let keyed = |rows: Vec<Map<String, Value>>, key: &str| {
            rows.into_iter()
                .map(|mut row| {
                    let name = take(&mut row, key).as_str().unwrap_or_default().to_owned();
                    for column in [key, "statement", "schema_revision"] {
                        row.remove(column);
                    }
                    row.retain(|_, value| !value.is_null());
                    (name, Value::Object(row))
                })
                .collect::<Map<_, _>>()
        };
        Ok(json!({"known_at_cursor": snapshot.known_at_cursor,
            "read_manifest_sha256": snapshot.read_manifest_sha256,
            "schema_revision": text.revision, "migration": text.migration,
            "statements": text.statements,
            "domains": keyed(domains, "domain"), "categories": keyed(categories, "category"),
            "tables": tables}))
    }

    /// The table names and their models as of `known_at_cursor`, for views
    /// that list tables beside other state read at that cursor.
    pub(super) async fn schema_tables(
        &self,
        known_at_cursor: u64,
    ) -> Result<Vec<Map<String, Value>>, RrdError> {
        self.schema_section("table", known_at_cursor).await
    }

    async fn schema_sections(
        &self,
        known_at_cursor: u64,
    ) -> Result<[Vec<Map<String, Value>>; 3], RrdError> {
        Ok([
            self.schema_section("table", known_at_cursor).await?,
            self.schema_section("domain", known_at_cursor).await?,
            self.schema_section("category", known_at_cursor).await?,
        ])
    }

    async fn schema_section(
        &self,
        section: &str,
        known_at_cursor: u64,
    ) -> Result<Vec<Map<String, Value>>, RrdError> {
        let query = format!("FROM schema:{section} AT VALID 0 KNOWN {known_at_cursor} PROJECT *");
        let request = execute_query(&query, self.scope(), &self.effective_query_budget().await?)?;
        let result = self
            .send(false, |session, options| async move {
                self.client.execute_query(&session, request, options).await
            })
            .await
            .map_err(|error| error.in_query(&query))?;
        if result.scope != self.scope() {
            return Err("the schema description changed the project scope".into());
        }
        Ok(result
            .rows
            .iter()
            .map(|row| {
                row.values
                    .iter()
                    .map(|(name, value)| (name.clone(), json_value(value)))
                    .collect()
            })
            .collect())
    }
}

fn take(row: &mut Map<String, Value>, column: &str) -> Value {
    row.remove(column).unwrap_or(Value::Null)
}

/// A schema value as JSON. Schema values are names, flags and small counts,
/// so a number goes as a JSON number; a decimal that is not one stays text.
pub(super) fn json_value(value: &QueryValue) -> Value {
    match value {
        QueryValue::Null => Value::Null,
        QueryValue::Bool(value) => Value::Bool(*value),
        QueryValue::Integer(value) => json!(value),
        QueryValue::Unsigned(value) => json!(value),
        QueryValue::Decimal(value) => value
            .parse::<serde_json::Number>()
            .map_or_else(|_| Value::String(value.clone()), Value::Number),
        QueryValue::String(value) | QueryValue::Digest(value) => Value::String(value.clone()),
        QueryValue::List(items) => Value::Array(items.iter().map(json_value).collect()),
        QueryValue::Map(entries) => Value::Object(
            entries
                .iter()
                .map(|(name, item)| (name.clone(), json_value(item)))
                .collect(),
        ),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn schema_values_keep_their_shape_as_json() {
        let value = QueryValue::Map(BTreeMap::from([
            ("dimensions".into(), QueryValue::Unsigned(3)),
            ("weight".into(), QueryValue::Decimal("0.5".into())),
            ("wide".into(), QueryValue::Decimal("not a number".into())),
            (
                "tags".into(),
                QueryValue::List(vec![QueryValue::String("a".into()), QueryValue::Null]),
            ),
        ]));
        assert_eq!(
            json_value(&value),
            json!({"dimensions": 3, "weight": 0.5, "wide": "not a number", "tags": ["a", null]})
        );
    }
}
