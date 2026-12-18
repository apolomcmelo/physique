alter table food_items add column if not exists barcode text;

create unique index if not exists food_items_user_barcode_unique
  on food_items (user_id, barcode)
  where barcode is not null;
