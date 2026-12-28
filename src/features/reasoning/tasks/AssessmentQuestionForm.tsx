import { Group, Select, Textarea, TextInput } from "@mantine/core";

/** What a person types to ask for one assessment, as typed. */
export interface AssessmentQuestion {
	mode: string;
	proposition: string;
	question: string;
	options: string;
	rubric: string;
	minimum: string;
	maximum: string;
	direction: "higher_is_better" | "lower_is_better";
	practiceText: string;
}

export const NEW_ASSESSMENT_QUESTION: AssessmentQuestion = {
	mode: "binary",
	proposition: "",
	question: "",
	options: "",
	rubric: "",
	minimum: "0",
	maximum: "1",
	direction: "higher_is_better",
	practiceText: "",
};

export interface AssessmentQuestionFormProps {
	question: AssessmentQuestion;
	/** Every change is a new question: the owner of this form drops any answer to the old one. */
	onChange: (question: AssessmentQuestion) => void;
	disabled: boolean;
}

/** The question of one assessment: its mode, what that mode asks, and the practice it is judged by. */
export function AssessmentQuestionForm({
	question,
	onChange,
	disabled,
}: AssessmentQuestionFormProps) {
	return (
		<>
			<Select
				label="Assessment mode"
				data={[
					{ value: "binary", label: "Binary" },
					{ value: "score", label: "Score" },
					{ value: "choice", label: "Choice" },
				]}
				value={question.mode}
				disabled={disabled}
				onChange={(value) => {
					onChange({ ...question, mode: value ?? "binary" });
				}}
			/>
			{question.mode === "binary" && (
				<TextInput
					label="Yes/no statement"
					value={question.proposition}
					maxLength={4096}
					disabled={disabled}
					onChange={(event) => {
						onChange({ ...question, proposition: event.currentTarget.value });
					}}
				/>
			)}
			{question.mode === "choice" && (
				<>
					<TextInput
						label="Choice question"
						value={question.question}
						maxLength={4096}
						disabled={disabled}
						onChange={(event) => {
							onChange({ ...question, question: event.currentTarget.value });
						}}
					/>
					<Textarea
						label="Choices, one per line"
						value={question.options}
						maxLength={16_000}
						disabled={disabled}
						onChange={(event) => {
							onChange({ ...question, options: event.currentTarget.value });
						}}
						minRows={3}
					/>
				</>
			)}
			{question.mode === "score" && (
				<>
					<Textarea
						label="Scoring criteria"
						value={question.rubric}
						maxLength={4096}
						disabled={disabled}
						onChange={(event) => {
							onChange({ ...question, rubric: event.currentTarget.value });
						}}
						minRows={3}
					/>
					<Group grow>
						<TextInput
							type="number"
							label="Minimum"
							value={question.minimum}
							disabled={disabled}
							onChange={(event) => {
								onChange({ ...question, minimum: event.currentTarget.value });
							}}
						/>
						<TextInput
							type="number"
							label="Maximum"
							value={question.maximum}
							disabled={disabled}
							onChange={(event) => {
								onChange({ ...question, maximum: event.currentTarget.value });
							}}
						/>
						<Select
							label="Direction"
							data={[
								{
									value: "higher_is_better",
									label: "Higher is better",
								},
								{
									value: "lower_is_better",
									label: "Lower is better",
								},
							]}
							value={question.direction}
							disabled={disabled}
							onChange={(value) => {
								onChange({
									...question,
									direction:
										value === "lower_is_better" ? value : "higher_is_better",
								});
							}}
						/>
					</Group>
				</>
			)}
			<Textarea
				label="Guidance or development practice"
				value={question.practiceText}
				maxLength={65_536}
				disabled={disabled}
				onChange={(event) => {
					onChange({ ...question, practiceText: event.currentTarget.value });
				}}
				minRows={4}
			/>
		</>
	);
}
