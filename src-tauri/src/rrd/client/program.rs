//! rrflowQL transaction programs: `BEGIN; ...; COMMIT;` or `...; CANCEL;`.
//!
//! A program declares or drops tables (`TABLE`, `DROP TABLE`), writes or
//! retires a record or a relation as text (`PUT`, `RETIRE`), and applies
//! typed mutations bound by name (`MUTATE $name`). The engine parses it,
//! checks the new schema against the data it constrains, and commits or
//! cancels it in one call, so nothing stays pending here. The text is sent as
//! written: only the engine reads a statement.
//!
//! The program runs in the session's one transaction, so a pending previewed
//! change is discarded first and the slot stays held until the program ends.
//! A `CANCEL` program checks only the program's form: the engine checks a
//! schema against live rows at commit, so a cancelled program can pass where
//! the same program would be refused at `COMMIT`.

use super::*;
use rrd_contract::{ExecuteQueryTransaction, QueryTransactionResult, TransactionMutation};

/// How long the engine may hold the program's transaction open.
const PROGRAM_TIMEOUT_MS: u64 = 30_000;
const OUTCOME_UNKNOWN: &str =
    "the engine's reply to this program was lost; read the schema to see whether it committed";

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct RrdQueryProgramRequest {
    pub program: String,
    /// The typed mutations the program's `MUTATE $name` statements apply.
    #[serde(default)]
    pub mutation_bindings: BTreeMap<String, TransactionMutation>,
}

/// The contract request for `request`, refused here when the engine could
/// never accept it.
pub(super) fn query_program(
    request: RrdQueryProgramRequest,
    scope: String,
) -> Result<ExecuteQueryTransaction, RrdError> {
    let execution = ExecuteQueryTransaction {
        scope,
        program: request.program,
        mutation_bindings: request.mutation_bindings,
        timeout_ms: PROGRAM_TIMEOUT_MS,
    };
    execution.validate().map_err(|error| error.to_string())?;
    Ok(execution)
}

impl NativeRrdClient {
    /// Runs one transaction program and returns the engine's outcome: the
    /// canonical program, whether it committed or was cancelled, and the
    /// commit receipt.
    pub async fn query_program(
        &self,
        request: RrdQueryProgramRequest,
    ) -> Result<QueryTransactionResult, RrdError> {
        let execution = query_program(request, self.scope())?;
        let _slot = self.release_pending_change().await?;
        let program = execution.program.clone();
        let lease = self.lease().await?;
        let options = self.ids.next(true)?;
        let result = self
            .client
            .execute_query_transaction(&lease.session, execution, options)
            .await;
        drop(lease);
        match result {
            Ok(outcome) => Ok(outcome),
            Err(error) if transaction::outcome_unknown(&error) => Err(OUTCOME_UNKNOWN.into()),
            Err(error) => Err(RrdError::sdk(error).in_query(&program)),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn request(program: &str) -> RrdQueryProgramRequest {
        RrdQueryProgramRequest {
            program: program.to_owned(),
            mutation_bindings: BTreeMap::new(),
        }
    }

    #[test]
    fn a_schema_program_binds_no_mutation() {
        let execution = query_program(
            request("BEGIN; TABLE note document (title string REQUIRED); COMMIT;"),
            "data".to_owned(),
        )
        .expect("a schema-only program is a valid request");
        assert_eq!(execution.timeout_ms, PROGRAM_TIMEOUT_MS);
        assert!(execution.mutation_bindings.is_empty());
    }

    #[test]
    fn a_program_of_write_statements_is_sent_as_written_and_binds_no_mutation() {
        let text = "BEGIN; PUT record prompt:p1 AT VALID 1100 (title \"one\"); \
                    PUT relation caused:c1 FROM prompt:p1 TO prompt:p2 AT VALID 1100 UNTIL 1900; \
                    RETIRE relation caused:c1 AT VALID 1300; COMMIT;";
        let execution = query_program(request(text), "data".to_owned())
            .expect("a program of write statements is a valid request");
        assert_eq!(execution.program, text);
        assert!(execution.mutation_bindings.is_empty());
    }

    #[test]
    fn an_empty_program_is_refused_before_it_is_sent() {
        assert!(query_program(request("   "), "data".to_owned()).is_err());
    }
}
