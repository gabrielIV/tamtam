// Item kinds and their tuning. Adding an item = add a kind here + a mesh builder in Items.ts.

export type IngredientKind = 'fruit' | 'milk' | 'flour';
export type ProductKind = 'juice' | 'smoothie' | 'dough' | 'bun';
/** Things that are neither ingredients nor products. */
export type OtherKind = 'plate';
export type ItemKind = IngredientKind | ProductKind | OtherKind;

export interface ItemDef {
  kind: ItemKind;
  label: string;
  /** Emoji used in HUD bubbles until real icons exist. */
  icon: string;
  /** Vertical space the item takes in the carry stack. */
  stackHeight: number;
}

export const ITEMS: Record<ItemKind, ItemDef> = {
  fruit: { kind: 'fruit', label: 'Orange', icon: '🍊', stackHeight: 0.42 },
  milk: { kind: 'milk', label: 'Milk', icon: '🥛', stackHeight: 0.5 },
  flour: { kind: 'flour', label: 'Flour', icon: '🌾', stackHeight: 0.4 },
  juice: { kind: 'juice', label: 'Orange juice', icon: '🧃', stackHeight: 0.5 },
  smoothie: { kind: 'smoothie', label: 'Smoothie', icon: '🥤', stackHeight: 0.58 },
  dough: { kind: 'dough', label: 'Dough', icon: '🥣', stackHeight: 0.34 },
  bun: { kind: 'bun', label: 'Sweet bun', icon: '🍞', stackHeight: 0.36 },
  plate: { kind: 'plate', label: 'Dirty plate', icon: '🍽️', stackHeight: 0.09 },
};

export interface SourceDef {
  kind: IngredientKind;
  /** Seconds between new items appearing in the pile. */
  regen: number;
  /** Max items waiting in the pile. */
  pileCap: number;
}

export const SOURCES: Record<IngredientKind, SourceDef> = {
  fruit: { kind: 'fruit', regen: 1.2, pileCap: 6 },
  milk: { kind: 'milk', regen: 1.8, pileCap: 6 },
  flour: { kind: 'flour', regen: 2.2, pileCap: 6 },
};
