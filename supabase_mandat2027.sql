-- ============================================================================
-- CCMVR · Plan-guide du mandat 2026-2032 — Enquête auprès des communes
-- Script SQL 100 % ADDITIF et NON-DESTRUCTIF
-- Ne supprime rien et ne modifie pas les tables existantes (SONDAGE_reponses,
-- SONDAGE_idees, sondage_voter_idee).
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. Tables dédiées (préfixe mandat2027_)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.mandat2027_elus (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    commune text NOT NULL,
    prenom text NOT NULL,
    nom text NOT NULL,
    nom_normalise text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    last_seen_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT mandat2027_elus_commune_nom_unique UNIQUE (commune, nom_normalise)
);

CREATE TABLE IF NOT EXISTS public.mandat2027_propositions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    commune text NOT NULL,
    thematique text NOT NULL,
    elu_id uuid NOT NULL REFERENCES public.mandat2027_elus(id) ON DELETE CASCADE,
    auteur_nom text NOT NULL,
    intitule text NOT NULL,
    description text NOT NULL,
    besoin_publics text NOT NULL,
    portee_communes text NOT NULL CHECK (portee_communes IN ('notre_commune', 'plusieurs_communes', 'toutes_communes')),
    communes_concernees text[] NOT NULL DEFAULT '{}',
    cout_investissement text NOT NULL,
    cout_fonctionnement text NOT NULL,
    financements text NOT NULL DEFAULT '',
    acteurs_associer text[] NOT NULL DEFAULT '{}',
    acteurs_autres text NOT NULL DEFAULT '',
    echeance text NOT NULL,
    indicateurs text NOT NULL DEFAULT '',
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.mandat2027_votes (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    commune text NOT NULL,
    thematique text NOT NULL,
    elu_id uuid NOT NULL REFERENCES public.mandat2027_elus(id) ON DELETE CASCADE,
    proposition_id uuid NOT NULL REFERENCES public.mandat2027_propositions(id) ON DELETE CASCADE,
    points integer NOT NULL CHECK (points >= 1 AND points <= 10),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT mandat2027_votes_elu_prop_unique UNIQUE (elu_id, proposition_id)
);

-- ----------------------------------------------------------------------------
-- 2. Index de performance
-- ----------------------------------------------------------------------------

CREATE INDEX IF NOT EXISTS idx_mandat2027_elus_commune
    ON public.mandat2027_elus (commune);

CREATE INDEX IF NOT EXISTS idx_mandat2027_prop_commune_theme
    ON public.mandat2027_propositions (commune, thematique);

CREATE INDEX IF NOT EXISTS idx_mandat2027_prop_elu_theme
    ON public.mandat2027_propositions (elu_id, thematique);

CREATE INDEX IF NOT EXISTS idx_mandat2027_votes_commune_theme
    ON public.mandat2027_votes (commune, thematique);

CREATE INDEX IF NOT EXISTS idx_mandat2027_votes_elu_theme
    ON public.mandat2027_votes (elu_id, thematique);

CREATE INDEX IF NOT EXISTS idx_mandat2027_votes_prop
    ON public.mandat2027_votes (proposition_id);

-- ----------------------------------------------------------------------------
-- 3. Sécurité RLS (aucun accès direct anonyme aux tables ; Admin uniquement)
-- ----------------------------------------------------------------------------

ALTER TABLE public.mandat2027_elus ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mandat2027_propositions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mandat2027_votes ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public'
          AND tablename = 'mandat2027_elus'
          AND policyname = 'mandat2027_admin_all_elus'
    ) THEN
        CREATE POLICY mandat2027_admin_all_elus
            ON public.mandat2027_elus
            FOR ALL
            TO authenticated
            USING (lower(coalesce(auth.jwt() ->> 'email', '')) IN ('admin2@ccmvr.fr', 'admin@ccmvr.fr'))
            WITH CHECK (lower(coalesce(auth.jwt() ->> 'email', '')) IN ('admin2@ccmvr.fr', 'admin@ccmvr.fr'));
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public'
          AND tablename = 'mandat2027_propositions'
          AND policyname = 'mandat2027_admin_all_propositions'
    ) THEN
        CREATE POLICY mandat2027_admin_all_propositions
            ON public.mandat2027_propositions
            FOR ALL
            TO authenticated
            USING (lower(coalesce(auth.jwt() ->> 'email', '')) IN ('admin2@ccmvr.fr', 'admin@ccmvr.fr'))
            WITH CHECK (lower(coalesce(auth.jwt() ->> 'email', '')) IN ('admin2@ccmvr.fr', 'admin@ccmvr.fr'));
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public'
          AND tablename = 'mandat2027_votes'
          AND policyname = 'mandat2027_admin_all_votes'
    ) THEN
        CREATE POLICY mandat2027_admin_all_votes
            ON public.mandat2027_votes
            FOR ALL
            TO authenticated
            USING (lower(coalesce(auth.jwt() ->> 'email', '')) IN ('admin2@ccmvr.fr', 'admin@ccmvr.fr'))
            WITH CHECK (lower(coalesce(auth.jwt() ->> 'email', '')) IN ('admin2@ccmvr.fr', 'admin@ccmvr.fr'));
    END IF;
END
$$;

-- ----------------------------------------------------------------------------
-- 4. Fonctions RPC sécurisées (cloisonnement par commune + anonymat auteur)
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.mandat2027_get_elus_commune(p_commune text)
RETURNS TABLE (
    id uuid,
    prenom text,
    nom text,
    last_seen_at timestamptz
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT e.id, e.prenom, e.nom, e.last_seen_at
    FROM public.mandat2027_elus e
    WHERE e.commune = trim(p_commune)
    ORDER BY e.nom ASC, e.prenom ASC;
$$;

CREATE OR REPLACE FUNCTION public.mandat2027_upsert_elu(
    p_commune text,
    p_prenom text,
    p_nom text
)
RETURNS TABLE (
    id uuid,
    commune text,
    prenom text,
    nom text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_commune text := trim(coalesce(p_commune, ''));
    v_prenom text := regexp_replace(trim(coalesce(p_prenom, '')), '\s+', ' ', 'g');
    v_nom text := regexp_replace(trim(coalesce(p_nom, '')), '\s+', ' ', 'g');
    v_norm text;
BEGIN
    IF v_commune = '' OR v_prenom = '' OR v_nom = '' THEN
        RAISE EXCEPTION 'Commune, prénom et nom sont obligatoires.';
    END IF;

    v_norm := lower(v_prenom || ' ' || v_nom);

    RETURN QUERY
    INSERT INTO public.mandat2027_elus (commune, prenom, nom, nom_normalise, last_seen_at)
    VALUES (v_commune, v_prenom, v_nom, v_norm, now())
    ON CONFLICT (commune, nom_normalise)
    DO UPDATE SET
        prenom = EXCLUDED.prenom,
        nom = EXCLUDED.nom,
        last_seen_at = now()
    RETURNING
        mandat2027_elus.id,
        mandat2027_elus.commune,
        mandat2027_elus.prenom,
        mandat2027_elus.nom;
END;
$$;

CREATE OR REPLACE FUNCTION public.mandat2027_get_commune_overview(
    p_commune text,
    p_elu_id uuid
)
RETURNS TABLE (
    thematique text,
    total_propositions bigint,
    total_points bigint,
    my_propositions_count bigint,
    my_points_used bigint
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
    WITH prop_stats AS (
        SELECT
            p.thematique,
            COUNT(*)::bigint AS total_propositions,
            COUNT(*) FILTER (WHERE p.elu_id = p_elu_id)::bigint AS my_propositions_count
        FROM public.mandat2027_propositions p
        WHERE p.commune = trim(p_commune)
        GROUP BY p.thematique
    ),
    vote_stats AS (
        SELECT
            v.thematique,
            COALESCE(SUM(v.points), 0)::bigint AS total_points,
            COALESCE(SUM(v.points) FILTER (WHERE v.elu_id = p_elu_id), 0)::bigint AS my_points_used
        FROM public.mandat2027_votes v
        WHERE v.commune = trim(p_commune)
        GROUP BY v.thematique
    ),
    themes AS (
        SELECT DISTINCT t.thematique
        FROM (
            SELECT thematique FROM prop_stats
            UNION
            SELECT thematique FROM vote_stats
        ) t
    )
    SELECT
        th.thematique,
        COALESCE(ps.total_propositions, 0)::bigint AS total_propositions,
        COALESCE(vs.total_points, 0)::bigint AS total_points,
        COALESCE(ps.my_propositions_count, 0)::bigint AS my_propositions_count,
        COALESCE(vs.my_points_used, 0)::bigint AS my_points_used
    FROM themes th
    LEFT JOIN prop_stats ps ON ps.thematique = th.thematique
    LEFT JOIN vote_stats vs ON vs.thematique = th.thematique;
$$;

CREATE OR REPLACE FUNCTION public.mandat2027_get_theme_data(
    p_commune text,
    p_thematique text,
    p_elu_id uuid
)
RETURNS TABLE (
    id uuid,
    intitule text,
    description text,
    besoin_publics text,
    portee_communes text,
    communes_concernees text[],
    cout_investissement text,
    cout_fonctionnement text,
    financements text,
    acteurs_associer text[],
    acteurs_autres text,
    echeance text,
    indicateurs text,
    created_at timestamptz,
    is_mine boolean,
    total_points bigint,
    voters_count bigint,
    my_points integer
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT
        p.id,
        p.intitule,
        p.description,
        p.besoin_publics,
        p.portee_communes,
        p.communes_concernees,
        p.cout_investissement,
        p.cout_fonctionnement,
        p.financements,
        p.acteurs_associer,
        p.acteurs_autres,
        p.echeance,
        p.indicateurs,
        p.created_at,
        (p.elu_id = p_elu_id) AS is_mine,
        COALESCE(SUM(v.points), 0)::bigint AS total_points,
        COUNT(v.id)::bigint AS voters_count,
        COALESCE(MAX(CASE WHEN v.elu_id = p_elu_id THEN v.points ELSE 0 END), 0)::integer AS my_points
    FROM public.mandat2027_propositions p
    LEFT JOIN public.mandat2027_votes v ON v.proposition_id = p.id
    WHERE p.commune = trim(p_commune)
      AND p.thematique = trim(p_thematique)
    GROUP BY p.id
    ORDER BY total_points DESC, p.created_at ASC;
$$;

CREATE OR REPLACE FUNCTION public.mandat2027_get_my_summary(
    p_commune text,
    p_elu_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_props jsonb;
    v_votes jsonb;
BEGIN
    SELECT COALESCE(jsonb_agg(row_to_json(t) ORDER BY t.thematique, t.created_at), '[]'::jsonb)
    INTO v_props
    FROM (
        SELECT
            p.id,
            p.thematique,
            p.intitule,
            p.echeance,
            p.cout_investissement,
            p.created_at,
            COALESCE((SELECT SUM(v.points) FROM public.mandat2027_votes v WHERE v.proposition_id = p.id), 0) AS total_points
        FROM public.mandat2027_propositions p
        WHERE p.commune = trim(p_commune)
          AND p.elu_id = p_elu_id
    ) t;

    SELECT COALESCE(jsonb_agg(row_to_json(t) ORDER BY t.thematique, t.points DESC), '[]'::jsonb)
    INTO v_votes
    FROM (
        SELECT
            v.thematique,
            v.proposition_id,
            p.intitule,
            (p.elu_id = p_elu_id) AS is_mine,
            v.points
        FROM public.mandat2027_votes v
        JOIN public.mandat2027_propositions p ON p.id = v.proposition_id
        WHERE v.commune = trim(p_commune)
          AND v.elu_id = p_elu_id
    ) t;

    RETURN jsonb_build_object(
        'propositions', v_props,
        'votes', v_votes
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.mandat2027_add_proposition(
    p_commune text,
    p_thematique text,
    p_elu_id uuid,
    p_intitule text,
    p_description text,
    p_besoin_publics text,
    p_portee_communes text,
    p_communes_concernees text[],
    p_cout_investissement text,
    p_cout_fonctionnement text,
    p_financements text,
    p_acteurs_associer text[],
    p_acteurs_autres text,
    p_echeance text,
    p_indicateurs text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_elu record;
    v_count integer;
    v_id uuid;
    v_created timestamptz;
BEGIN
    SELECT id, commune, prenom, nom
    INTO v_elu
    FROM public.mandat2027_elus
    WHERE id = p_elu_id
    FOR UPDATE;

    IF NOT FOUND OR v_elu.commune <> trim(p_commune) THEN
        RAISE EXCEPTION 'Profil élu introuvable pour cette commune.';
    END IF;

    SELECT COUNT(*)::integer
    INTO v_count
    FROM public.mandat2027_propositions
    WHERE elu_id = p_elu_id
      AND thematique = trim(p_thematique);

    IF v_count >= 3 THEN
        RAISE EXCEPTION 'Vous avez déjà atteint le maximum de 3 propositions pour cette thématique.';
    END IF;

    IF trim(coalesce(p_intitule, '')) = '' OR trim(coalesce(p_description, '')) = '' OR trim(coalesce(p_besoin_publics, '')) = '' THEN
        RAISE EXCEPTION 'Les champs obligatoires de la proposition doivent être renseignés.';
    END IF;

    INSERT INTO public.mandat2027_propositions (
        commune,
        thematique,
        elu_id,
        auteur_nom,
        intitule,
        description,
        besoin_publics,
        portee_communes,
        communes_concernees,
        cout_investissement,
        cout_fonctionnement,
        financements,
        acteurs_associer,
        acteurs_autres,
        echeance,
        indicateurs
    )
    VALUES (
        v_elu.commune,
        trim(p_thematique),
        p_elu_id,
        v_elu.prenom || ' ' || v_elu.nom,
        left(trim(p_intitule), 120),
        trim(p_description),
        trim(p_besoin_publics),
        p_portee_communes,
        COALESCE(p_communes_concernees, '{}'),
        p_cout_investissement,
        p_cout_fonctionnement,
        trim(coalesce(p_financements, '')),
        COALESCE(p_acteurs_associer, '{}'),
        trim(coalesce(p_acteurs_autres, '')),
        p_echeance,
        trim(coalesce(p_indicateurs, ''))
    )
    RETURNING id, created_at INTO v_id, v_created;

    UPDATE public.mandat2027_elus SET last_seen_at = now() WHERE id = p_elu_id;

    RETURN jsonb_build_object(
        'id', v_id,
        'created_at', v_created
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.mandat2027_adjust_vote(
    p_elu_id uuid,
    p_proposition_id uuid,
    p_delta integer
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_elu record;
    v_prop record;
    v_current_pts integer := 0;
    v_new_pts integer := 0;
    v_theme_total_before integer := 0;
    v_theme_total_after integer := 0;
    v_prop_total bigint := 0;
    v_voters_count bigint := 0;
BEGIN
    IF p_delta IS NULL OR p_delta = 0 OR abs(p_delta) > 10 THEN
        RAISE EXCEPTION 'Variation de points invalide.';
    END IF;

    SELECT id, commune
    INTO v_elu
    FROM public.mandat2027_elus
    WHERE id = p_elu_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Profil élu introuvable.';
    END IF;

    SELECT id, commune, thematique
    INTO v_prop
    FROM public.mandat2027_propositions
    WHERE id = p_proposition_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Proposition introuvable.';
    END IF;

    IF v_prop.commune <> v_elu.commune THEN
        RAISE EXCEPTION 'Accès refusé : proposition appartenant à une autre commune.';
    END IF;

    SELECT COALESCE(points, 0)
    INTO v_current_pts
    FROM public.mandat2027_votes
    WHERE elu_id = p_elu_id
      AND proposition_id = p_proposition_id;

    v_new_pts := v_current_pts + p_delta;

    IF v_new_pts < 0 THEN
        v_new_pts := 0;
    END IF;

    SELECT COALESCE(SUM(points), 0)::integer
    INTO v_theme_total_before
    FROM public.mandat2027_votes
    WHERE elu_id = p_elu_id
      AND thematique = v_prop.thematique;

    v_theme_total_after := v_theme_total_before - v_current_pts + v_new_pts;

    IF v_theme_total_after > 10 THEN
        RAISE EXCEPTION 'Vous avez atteint le maximum de 10 points à répartir sur cette thématique.';
    END IF;

    IF v_new_pts = 0 THEN
        DELETE FROM public.mandat2027_votes
        WHERE elu_id = p_elu_id
          AND proposition_id = p_proposition_id;
    ELSE
        INSERT INTO public.mandat2027_votes (commune, thematique, elu_id, proposition_id, points, updated_at)
        VALUES (v_elu.commune, v_prop.thematique, p_elu_id, p_proposition_id, v_new_pts, now())
        ON CONFLICT (elu_id, proposition_id)
        DO UPDATE SET
            points = EXCLUDED.points,
            updated_at = now();
    END IF;

    UPDATE public.mandat2027_elus SET last_seen_at = now() WHERE id = p_elu_id;

    SELECT COALESCE(SUM(points), 0)::bigint, COUNT(*)::bigint
    INTO v_prop_total, v_voters_count
    FROM public.mandat2027_votes
    WHERE proposition_id = p_proposition_id;

    RETURN jsonb_build_object(
        'my_points', v_new_pts,
        'total_points', v_prop_total,
        'voters_count', v_voters_count,
        'my_theme_points_used', v_theme_total_after,
        'remaining_points', 10 - v_theme_total_after
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.mandat2027_reset_theme_votes(
    p_elu_id uuid,
    p_thematique text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    DELETE FROM public.mandat2027_votes
    WHERE elu_id = p_elu_id
      AND thematique = trim(p_thematique);

    UPDATE public.mandat2027_elus SET last_seen_at = now() WHERE id = p_elu_id;

    RETURN jsonb_build_object('remaining_points', 10);
END;
$$;

-- Permissions d'exécution pour les clients web (anon + authenticated)
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mandat2027_get_elus_commune(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mandat2027_upsert_elu(text, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mandat2027_get_commune_overview(text, uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mandat2027_get_theme_data(text, text, uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mandat2027_get_my_summary(text, uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mandat2027_add_proposition(text, text, uuid, text, text, text, text, text[], text, text, text, text[], text, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mandat2027_adjust_vote(uuid, uuid, integer) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mandat2027_reset_theme_votes(uuid, text) TO anon, authenticated;
