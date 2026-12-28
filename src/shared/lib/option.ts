/** One of the values a person can choose from, as a menu or a field offers it. */
export interface Option<T extends string = string> {
	label: string;
	value: T;
	description?: string;
	icon?: string;
}
