-- Noor Parfum · compra del 07/12/2026 (United Perfumes)
-- Ejecutar una vez en Supabase › SQL Editor. Si se ejecuta de nuevo no duplica nada.
-- Crea los productos que falten y registra la compra (el stock sube solo).
-- El 9 AM Blue no llegó, así que no está incluido: total S/ 910 (de S/ 1,020).
-- "costo" es el precio unitario de la boleta; la app lo usa para repartir lo pagado.

do $$
declare
  r jsonb; cod text; items jsonb := '[]'::jsonb;
  lista jsonb := '[
    {"nombre":"Art of Universe","marca":"Lattafa Pride","categoria":"Perfume","para":"Unisex","ml":100,"precio":199,"stockMin":1,
     "descripcion":"Cítrico aromático: mandarina, jengibre, menta, pera, ámbar y cedro.","cant":2,"costo":150},
    {"nombre":"Bon Bon","marca":"Armaf","categoria":"Perfume","para":"Unisex","ml":100,"precio":179,"stockMin":1,
     "descripcion":"Frutal floral goloso: mandarina, manzana verde, papaya, peonía, almizcle y sándalo.","cant":2,"costo":125},
    {"nombre":"Set Pride Collection 5 x 20 ml","marca":"Lattafa","categoria":"Set","para":"Unisex","ml":100,"precio":179,"stockMin":1,
     "descripcion":"Nebras, Art of Wood, Art of Universe, Ansaam Gold y Kashan en 20 ml.","cant":2,"costo":115},
    {"nombre":"Set My Yara Collection 4 x 25 ml","marca":"Lattafa","categoria":"Set","para":"Damas","ml":100,"precio":199,"stockMin":1,
     "descripcion":"Yara, Yara Moi, Yara Tous y Yara Candy en 25 ml.","cant":1,"costo":130}
  ]'::jsonb;
begin
  if exists (select 1 from public.compras where data->>'nombre' = 'Compra 07/12 · Lattafa y Armaf') then
    raise notice 'Esta compra ya estaba registrada. No se cambió nada.';
    return;
  end if;

  for r in select * from jsonb_array_elements(lista) loop
    select id into cod from public.productos where lower(data->>'nombre') = lower(r->>'nombre')
       or (r->>'nombre' like '%Pride%' and data->>'nombre' ~* 'pri(d|m)e.*collection')
       or (r->>'nombre' like '%Yara%' and data->>'nombre' ~* '(mini|my) yara')
       or (r->>'nombre' = 'Bon Bon' and data->>'nombre' ~* 'bo[nm] ?bo[nm]')
       or (r->>'nombre' = 'Art of Universe' and data->>'nombre' ~* 'universe') limit 1;
    if cod is null then
      select 'P' || lpad((coalesce(max(substring(id from 2)::int), 0) + 1)::text, 2, '0') into cod
        from public.productos where id ~ '^P[0-9]+$';
      insert into public.productos (id, data)
        values (cod, (r - 'cant' - 'costo') || jsonb_build_object('codigo', cod));
      raise notice 'Producto creado: % → %', r->>'nombre', cod;
    end if;
    items := items || jsonb_build_array(jsonb_build_object(
      'codigo', cod, 'cant', (r->>'cant')::int, 'regalo', false, 'precioRef', (r->>'costo')::numeric));
  end loop;

  insert into public.compras (data) values (jsonb_build_object(
    'fecha', '2026-12-07', 'nombre', 'Compra 07/12 · Lattafa y Armaf', 'proveedor', 'United Perfumes',
    'pagadoPor', 'Ambos (50/50)', 'monto', 910, 'envio', 0, 'items', items,
    'creado', (extract(epoch from now()) * 1000)::bigint, 'por', 'Supabase SQL'));
  raise notice 'Compra registrada: 7 unidades, S/ 910.';
end $$;
