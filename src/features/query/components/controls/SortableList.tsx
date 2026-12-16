import {
	closestCorners,
	DndContext,
	type DragEndEvent,
	KeyboardSensor,
	PointerSensor,
	useSensor,
	useSensors,
} from "@dnd-kit/core";
import { restrictToVerticalAxis, restrictToWindowEdges } from "@dnd-kit/modifiers";
import {
	arrayMove,
	SortableContext,
	sortableKeyboardCoordinates,
	useSortable,
	verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import type { ReactNode } from "react";

/** How far the pointer moves before a press is a drag and no longer a click, in pixels. */
const DRAG_AFTER = 10;

/** What a row needs to be dragged by. */
export interface Drag {
	dragging: boolean;
	/** Spread on the element the row is taken hold of by. */
	handle: Record<string, unknown>;
}

function SortableRow(props: { id: string; children: (drag: Drag) => ReactNode }) {
	const row = useSortable({ id: props.id });
	return (
		<div
			ref={row.setNodeRef}
			style={{
				transform: CSS.Translate.toString(row.transform),
				transition: row.transition,
				zIndex: row.isDragging ? 1 : undefined,
			}}
		>
			{props.children({
				dragging: row.isDragging,
				handle: { ...row.attributes, ...row.listeners },
			})}
		</div>
	);
}

export interface SortableListProps<T> {
	items: T[];
	onSorted: (items: T[]) => void;
	children: (item: T, drag: Drag) => ReactNode;
}

/** A column whose rows are put in order by dragging, or with the keyboard. */
export function SortableList<T extends { id: string }>(props: SortableListProps<T>) {
	const { items, onSorted, children } = props;
	const sensors = useSensors(
		useSensor(PointerSensor, { activationConstraint: { distance: DRAG_AFTER } }),
		useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
	);
	const place = (id: unknown) => items.findIndex((item) => item.id === id);
	const drop = ({ active, over }: DragEndEvent) => {
		if (over && over.id !== active.id) {
			onSorted(arrayMove(items, place(active.id), place(over.id)));
		}
	};
	return (
		<DndContext
			sensors={sensors}
			collisionDetection={closestCorners}
			modifiers={[restrictToWindowEdges, restrictToVerticalAxis]}
			onDragEnd={drop}
		>
			<SortableContext
				items={items}
				strategy={verticalListSortingStrategy}
			>
				{items.map((item) => (
					<SortableRow
						key={item.id}
						id={item.id}
					>
						{(drag) => children(item, drag)}
					</SortableRow>
				))}
			</SortableContext>
		</DndContext>
	);
}
