-- Recompõe saldosfinanceiro a partir da soma das transações por competência.
CREATE OR REPLACE FUNCTION public.recompose_saldosfinanceiro()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_start date;
  v_end date;
  v_cursor date;
  v_ano integer;
  v_mes integer;
  v_entradas numeric;
  v_saidas numeric;
  v_saldo_anterior numeric := 0;
  v_saldo numeric;
BEGIN
  SELECT
    MIN(to_date(substring("date" FROM 1 FOR 7) || '-01', 'YYYY-MM-DD')),
    MAX(to_date(substring("date" FROM 1 FOR 7) || '-01', 'YYYY-MM-DD'))
  INTO v_start, v_end
  FROM "transactions"
  WHERE "date" ~ '^\d{4}-\d{2}';

  IF v_start IS NULL THEN
    v_start := date_trunc('month', CURRENT_DATE)::date;
    v_end := v_start;
  END IF;

  IF v_end < date_trunc('month', CURRENT_DATE)::date THEN
    v_end := date_trunc('month', CURRENT_DATE)::date;
  END IF;

  v_cursor := v_start;
  WHILE v_cursor <= v_end LOOP
    v_ano := EXTRACT(YEAR FROM v_cursor)::integer;
    v_mes := EXTRACT(MONTH FROM v_cursor)::integer;

    SELECT
      COALESCE(SUM(CASE WHEN "type" = 'income' THEN "amount" ELSE 0 END), 0),
      COALESCE(SUM(CASE WHEN "type" = 'income' THEN 0 ELSE "amount" END), 0)
    INTO v_entradas, v_saidas
    FROM "transactions"
    WHERE "date" LIKE to_char(v_cursor, 'YYYY-MM') || '%';

    v_saldo := v_saldo_anterior + v_entradas - v_saidas;

    INSERT INTO "saldosfinanceiro" (
      "tenantId",
      "ano",
      "mes",
      "totalEntradas",
      "totalSaidas",
      "saldoAnterior",
      "saldo",
      "createdAt",
      "updatedAt"
    )
    VALUES (
      1,
      v_ano,
      v_mes,
      v_entradas,
      v_saidas,
      v_saldo_anterior,
      v_saldo,
      CURRENT_TIMESTAMP,
      CURRENT_TIMESTAMP
    )
    ON CONFLICT ("ano", "mes") DO UPDATE SET
      "totalEntradas" = EXCLUDED."totalEntradas",
      "totalSaidas" = EXCLUDED."totalSaidas",
      "saldoAnterior" = EXCLUDED."saldoAnterior",
      "saldo" = EXCLUDED."saldo",
      "updatedAt" = CURRENT_TIMESTAMP;

    v_saldo_anterior := v_saldo;
    v_cursor := (v_cursor + INTERVAL '1 month')::date;
  END LOOP;

  DELETE FROM "saldosfinanceiro"
  WHERE make_date("ano", "mes", 1) < v_start
     OR make_date("ano", "mes", 1) > v_end;
END;
$$;

CREATE OR REPLACE FUNCTION public.trg_recompose_saldosfinanceiro()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public.recompose_saldosfinanceiro();
  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.recompose_saldosfinanceiro() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.trg_recompose_saldosfinanceiro() FROM PUBLIC;

DROP TRIGGER IF EXISTS transactions_recompose_saldos ON "transactions";

-- Atualização, inclusão e exclusão alteram o saldo da competência.
CREATE TRIGGER transactions_recompose_saldos
AFTER INSERT OR UPDATE OR DELETE ON "transactions"
FOR EACH STATEMENT
EXECUTE PROCEDURE public.trg_recompose_saldosfinanceiro();

SELECT public.recompose_saldosfinanceiro();
