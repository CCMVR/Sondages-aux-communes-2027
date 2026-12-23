-- ============================================================================
-- CCMVR · Plan-guide du mandat 2026-2032 — Enquête auprès des communes (v4.4)
-- Démarche en 5 étapes / 5 phases pilotées en Admin :
--   Étape 1 : Boîte à idées individuelle (confidentialité stricte + édition/suppression)
--   Étape 2 : Sélection en conseil municipal (vote Pour/Contre/Abstention + Top 3 automatique)
--   Étape 3 : Arbitrage en commission EPCI (Top 3 communaux + code commission + vote live)
--   Étape 4 : Analyse technicien CCMVR (constellation, repêchage #4/#5, grille slide 35)
--   Étape 5 : Plan de mandat définitif (3 axes/commission + frise chronologique dynamique)
--
-- Script 100 % ADDITIF et NON-DESTRUCTIF :
-- Aucun DROP, aucun TRUNCATE, aucune altération des tables SONDAGE_* existantes.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. Tables principales et évolution additive de mandat2027_propositions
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

-- Colonnes additives pour la gestion des doublons (v2)
ALTER TABLE public.mandat2027_propositions
    ADD COLUMN IF NOT EXISTS statut text NOT NULL DEFAULT 'active';

ALTER TABLE public.mandat2027_propositions
    ADD COLUMN IF NOT EXISTS merged_into_id uuid REFERENCES public.mandat2027_propositions(id) ON DELETE SET NULL;

-- Table historique v1 conservée sans modification pour non-destruction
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

-- Configuration globale, pilotage des phases (manuel / dates / par thématique) & live commission
CREATE TABLE IF NOT EXISTS public.mandat2027_config (
    id text PRIMARY KEY DEFAULT 'global',
    mode_pilotage text NOT NULL DEFAULT 'manuel' CHECK (mode_pilotage IN ('manuel', 'dates')),
    phase_globale integer NOT NULL DEFAULT 1 CHECK (phase_globale BETWEEN 1 AND 3),
    date_debut_phase2 timestamptz,
    date_debut_phase3 timestamptz,
    phase_overrides jsonb NOT NULL DEFAULT '{}'::jsonb,
    commission_live_theme text,
    commission_live_open boolean NOT NULL DEFAULT false,
    updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.mandat2027_config (id)
VALUES ('global')
ON CONFLICT (id) DO NOTHING;

-- Codes communaux simples pour sécuriser la validation des paniers (Étape 2 - Option A)
CREATE TABLE IF NOT EXISTS public.mandat2027_commune_codes (
    commune text PRIMARY KEY,
    code_acces text NOT NULL,
    updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.mandat2027_commune_codes (commune, code_acces) VALUES
    ('Bas-en-Basset', 'COM-' || upper(substr(encode(gen_random_bytes(4), 'hex'), 1, 6))),
    ('Beauzac', 'COM-' || upper(substr(encode(gen_random_bytes(4), 'hex'), 1, 6))),
    ('Boisset', 'COM-' || upper(substr(encode(gen_random_bytes(4), 'hex'), 1, 6))),
    ('La Chapelle-d''Aurec', 'COM-' || upper(substr(encode(gen_random_bytes(4), 'hex'), 1, 6))),
    ('Les Villettes', 'COM-' || upper(substr(encode(gen_random_bytes(4), 'hex'), 1, 6))),
    ('Malvalette', 'COM-' || upper(substr(encode(gen_random_bytes(4), 'hex'), 1, 6))),
    ('Monistrol-sur-Loire', 'COM-' || upper(substr(encode(gen_random_bytes(4), 'hex'), 1, 6))),
    ('Saint-André-de-Chalencon', 'COM-' || upper(substr(encode(gen_random_bytes(4), 'hex'), 1, 6))),
    ('Saint-Pal-de-Chalencon', 'COM-' || upper(substr(encode(gen_random_bytes(4), 'hex'), 1, 6))),
    ('Saint-Pal-de-Mons', 'COM-' || upper(substr(encode(gen_random_bytes(4), 'hex'), 1, 6))),
    ('Sainte-Sigolène', 'COM-' || upper(substr(encode(gen_random_bytes(4), 'hex'), 1, 6))),
    ('Solignac-sous-Roche', 'COM-' || upper(substr(encode(gen_random_bytes(4), 'hex'), 1, 6))),
    ('Tiranges', 'COM-' || upper(substr(encode(gen_random_bytes(4), 'hex'), 1, 6))),
    ('Valprivas', 'COM-' || upper(substr(encode(gen_random_bytes(4), 'hex'), 1, 6)))
ON CONFLICT (commune) DO NOTHING;

-- Soutiens individuels « Moi aussi » en Étape 1 (lorsque l'élu déplie la liste anti-doublon)
CREATE TABLE IF NOT EXISTS public.mandat2027_soutiens_p1 (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    thematique text NOT NULL,
    elu_id uuid NOT NULL REFERENCES public.mandat2027_elus(id) ON DELETE CASCADE,
    proposition_id uuid NOT NULL REFERENCES public.mandat2027_propositions(id) ON DELETE CASCADE,
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT mandat2027_soutiens_p1_unique UNIQUE (elu_id, proposition_id)
);

-- Paniers consolidés des communes en Étape 2 (3 idées max par commune × thématique)
CREATE TABLE IF NOT EXISTS public.mandat2027_paniers_communes (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    commune text NOT NULL,
    thematique text NOT NULL,
    proposition_id uuid NOT NULL REFERENCES public.mandat2027_propositions(id) ON DELETE CASCADE,
    rang integer NOT NULL CHECK (rang BETWEEN 1 AND 3),
    valide_par text NOT NULL DEFAULT '',
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT mandat2027_paniers_commune_theme_prop_unique UNIQUE (commune, thematique, proposition_id),
    CONSTRAINT mandat2027_paniers_commune_theme_rang_unique UNIQUE (commune, thematique, rang)
);

-- Votes smartphone en direct des membres de commission en Étape 3
CREATE TABLE IF NOT EXISTS public.mandat2027_votes_commission (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    thematique text NOT NULL,
    proposition_id uuid NOT NULL REFERENCES public.mandat2027_propositions(id) ON DELETE CASCADE,
    elu_id uuid NOT NULL REFERENCES public.mandat2027_elus(id) ON DELETE CASCADE,
    vote text NOT NULL CHECK (vote IN ('pour', 'contre', 'abstention')),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT mandat2027_votes_commission_unique UNIQUE (elu_id, proposition_id)
);

-- Arbitrages et grille d'analyse des commissions (Slide 35)
CREATE TABLE IF NOT EXISTS public.mandat2027_arbitrages_commission (
    proposition_id uuid PRIMARY KEY REFERENCES public.mandat2027_propositions(id) ON DELETE CASCADE,
    thematique text NOT NULL,
    voix_pour_manuel integer,
    voix_contre_manuel integer,
    voix_abstention_manuel integer,
    retenue_top3 boolean NOT NULL DEFAULT false,
    rang_commission integer,
    est_competence text NOT NULL DEFAULT '',
    enjeux_servis text[] NOT NULL DEFAULT '{}',
    coherent_financier text NOT NULL DEFAULT '',
    decision text NOT NULL DEFAULT '',
    indicateurs_valides text NOT NULL DEFAULT '',
    commentaire text NOT NULL DEFAULT '',
    updated_at timestamptz NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 2. Index de performance
-- ----------------------------------------------------------------------------

CREATE INDEX IF NOT EXISTS idx_mandat2027_elus_commune ON public.mandat2027_elus (commune);
CREATE INDEX IF NOT EXISTS idx_mandat2027_prop_commune_theme ON public.mandat2027_propositions (commune, thematique);
CREATE INDEX IF NOT EXISTS idx_mandat2027_prop_theme_statut ON public.mandat2027_propositions (thematique, statut);
CREATE INDEX IF NOT EXISTS idx_mandat2027_prop_elu_theme ON public.mandat2027_propositions (elu_id, thematique);
CREATE INDEX IF NOT EXISTS idx_mandat2027_soutiens_prop ON public.mandat2027_soutiens_p1 (proposition_id);
CREATE INDEX IF NOT EXISTS idx_mandat2027_paniers_theme ON public.mandat2027_paniers_communes (thematique, proposition_id);
CREATE INDEX IF NOT EXISTS idx_mandat2027_paniers_commune ON public.mandat2027_paniers_communes (commune, thematique);
CREATE INDEX IF NOT EXISTS idx_mandat2027_vcomm_prop ON public.mandat2027_votes_commission (proposition_id);
CREATE INDEX IF NOT EXISTS idx_mandat2027_arb_theme ON public.mandat2027_arbitrages_commission (thematique);

-- ----------------------------------------------------------------------------
-- 3. Sécurité RLS (aucun accès anonyme direct ; Admins autorisés uniquement)
-- ----------------------------------------------------------------------------

ALTER TABLE public.mandat2027_elus ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mandat2027_propositions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mandat2027_votes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mandat2027_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mandat2027_commune_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mandat2027_soutiens_p1 ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mandat2027_paniers_communes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mandat2027_votes_commission ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mandat2027_arbitrages_commission ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
    tbl text;
    pol text;
    tables text[] := ARRAY[
        'mandat2027_elus',
        'mandat2027_propositions',
        'mandat2027_votes',
        'mandat2027_config',
        'mandat2027_commune_codes',
        'mandat2027_soutiens_p1',
        'mandat2027_paniers_communes',
        'mandat2027_votes_commission',
        'mandat2027_arbitrages_commission'
    ];
BEGIN
    FOREACH tbl IN ARRAY tables LOOP
        pol := 'mandat2027_admin_all_' || replace(tbl, 'mandat2027_', '');
        IF NOT EXISTS (
            SELECT 1 FROM pg_policies
            WHERE schemaname = 'public' AND tablename = tbl AND policyname = pol
        ) THEN
            EXECUTE format(
                'CREATE POLICY %I ON public.%I FOR ALL TO authenticated ' ||
                'USING (lower(coalesce((select auth.jwt()) ->> ''email'', '''')) IN (''admin2@ccmvr.fr'', ''admin@ccmvr.fr'')) ' ||
                'WITH CHECK (lower(coalesce((select auth.jwt()) ->> ''email'', '''')) IN (''admin2@ccmvr.fr'', ''admin@ccmvr.fr''))',
                pol, tbl
            );
        END IF;
    END LOOP;
END
$$;

-- ----------------------------------------------------------------------------
-- 4. Fonctions RPC sécurisées (SECURITY DEFINER)
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.mandat2027_resolve_phase(p_thematique text)
RETURNS integer
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_cfg public.mandat2027_config%ROWTYPE;
    v_override text;
    v_phase integer;
BEGIN
    SELECT * INTO v_cfg FROM public.mandat2027_config WHERE id = 'global';
    IF NOT FOUND THEN
        RETURN 1;
    END IF;

    IF p_thematique IS NOT NULL AND v_cfg.phase_overrides ? p_thematique THEN
        v_override := v_cfg.phase_overrides ->> p_thematique;
        IF v_override IN ('1', '2', '3') THEN
            RETURN v_override::integer;
        END IF;
    END IF;

    IF v_cfg.mode_pilotage = 'dates' THEN
        v_phase := 1;
        IF v_cfg.date_debut_phase2 IS NOT NULL AND now() >= v_cfg.date_debut_phase2 THEN
            v_phase := 2;
        END IF;
        IF v_cfg.date_debut_phase3 IS NOT NULL AND now() >= v_cfg.date_debut_phase3 THEN
            v_phase := 3;
        END IF;
        RETURN v_phase;
    END IF;

    RETURN COALESCE(v_cfg.phase_globale, 1);
END;
$$;

CREATE OR REPLACE FUNCTION public.mandat2027_get_phases_state()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_cfg public.mandat2027_config%ROWTYPE;
    v_themes text[] := ARRAY[
        'eau_assainissement', 'environnement_energie', 'enfance_jeunesse_solidarite',
        'sport_culture', 'mobilite', 'economie', 'tourisme', 'gemapi',
        'batiment_travaux', 'dechets', 'cooperation_mutualisation', 'logement_pvd'
    ];
    v_th text;
    v_eff jsonb := '{}'::jsonb;
BEGIN
    SELECT * INTO v_cfg FROM public.mandat2027_config WHERE id = 'global';
    FOREACH v_th IN ARRAY v_themes LOOP
        v_eff := v_eff || jsonb_build_object(v_th, public.mandat2027_resolve_phase(v_th));
    END LOOP;

    RETURN jsonb_build_object(
        'mode_pilotage', COALESCE(v_cfg.mode_pilotage, 'manuel'),
        'phase_globale', COALESCE(v_cfg.phase_globale, 1),
        'date_debut_phase2', v_cfg.date_debut_phase2,
        'date_debut_phase3', v_cfg.date_debut_phase3,
        'phase_overrides', COALESCE(v_cfg.phase_overrides, '{}'::jsonb),
        'commission_live_theme', v_cfg.commission_live_theme,
        'commission_live_open', COALESCE(v_cfg.commission_live_open, false),
        'effective_phases', v_eff
    );
END;
$$;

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
#variable_conflict use_column
DECLARE
    v_commune text := trim(coalesce(p_commune, ''));
    v_prenom text := regexp_replace(trim(coalesce(p_prenom, '')), '\s+', ' ', 'g');
    v_nom text := regexp_replace(trim(coalesce(p_nom, '')), '\s+', ' ', 'g');
    v_norm text;
BEGIN
    IF v_commune = '' OR v_prenom = '' OR v_nom = '' THEN
        RAISE EXCEPTION 'Commune, prénom et nom sont obligatoires.';
    END IF;

    v_norm := lower(trim(regexp_replace(
        regexp_replace(
            translate(
                replace(replace(lower(v_prenom || ' ' || v_nom), 'œ', 'oe'), 'æ', 'ae'),
                'àáâãäåçèéêëìíîïñòóôõöùúûüýÿ',
                'aaaaaaceeeeiiiinooooouuuuyy'
            ),
            '[-''’_]+', ' ', 'g'
        ),
        '\s+', ' ', 'g'
    )));

    RETURN QUERY
    INSERT INTO public.mandat2027_elus (commune, prenom, nom, nom_normalise, last_seen_at)
    VALUES (v_commune, v_prenom, v_nom, v_norm, now())
    ON CONFLICT ON CONSTRAINT mandat2027_elus_commune_nom_unique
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

CREATE OR REPLACE FUNCTION public.mandat2027_get_user_overview(
    p_commune text,
    p_elu_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_phases jsonb;
    v_overview jsonb;
    v_themes text[] := ARRAY[
        'eau_assainissement', 'environnement_energie', 'enfance_jeunesse_solidarite',
        'sport_culture', 'mobilite', 'economie', 'tourisme', 'gemapi',
        'batiment_travaux', 'dechets', 'cooperation_mutualisation', 'logement_pvd'
    ];
BEGIN
    v_phases := public.mandat2027_get_phases_state();

    SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb)
    INTO v_overview
    FROM (
        SELECT
            th AS thematique,
            public.mandat2027_resolve_phase(th) AS phase,
            (
                SELECT COUNT(*)::bigint
                FROM public.mandat2027_propositions p
                WHERE p.thematique = th AND p.elu_id = p_elu_id AND p.statut = 'active'
            ) AS my_propositions_count,
            (
                SELECT COUNT(*)::bigint
                FROM public.mandat2027_propositions p
                WHERE p.thematique = th AND p.statut = 'active'
            ) AS territory_propositions_count,
            (
                SELECT COUNT(*)::bigint
                FROM public.mandat2027_paniers_communes b
                WHERE b.thematique = th AND b.commune = trim(p_commune)
            ) AS commune_basket_count,
            (
                SELECT COUNT(*)::bigint
                FROM public.mandat2027_arbitrages_commission a
                WHERE a.thematique = th AND a.retenue_top3 = true
            ) AS commission_top3_count
        FROM unnest(v_themes) AS th
    ) t;

    RETURN jsonb_build_object(
        'phases', v_phases,
        'overview', v_overview
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.mandat2027_get_phase1_mine(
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
    created_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT
        p.id, p.intitule, p.description, p.besoin_publics, p.portee_communes,
        p.communes_concernees, p.cout_investissement, p.cout_fonctionnement,
        p.financements, p.acteurs_associer, p.acteurs_autres, p.echeance,
        p.indicateurs, p.created_at
    FROM public.mandat2027_propositions p
    WHERE p.elu_id = p_elu_id
      AND p.commune = trim(p_commune)
      AND p.thematique = trim(p_thematique)
      AND p.statut = 'active'
    ORDER BY p.created_at ASC;
$$;

-- Catalogue territorial 100 % neutre & anonyme (aucun auteur_nom, aucune commune d'origine)
CREATE OR REPLACE FUNCTION public.mandat2027_get_territory_catalog(
    p_thematique text,
    p_elu_id uuid,
    p_commune text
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
    soutiens_count bigint,
    i_supported boolean,
    in_my_commune_basket boolean,
    my_commune_rang integer
)
LANGUAGE sql
STABLE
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
        (SELECT COUNT(*)::bigint FROM public.mandat2027_soutiens_p1 s WHERE s.proposition_id = p.id) AS soutiens_count,
        EXISTS (SELECT 1 FROM public.mandat2027_soutiens_p1 s WHERE s.proposition_id = p.id AND s.elu_id = p_elu_id) AS i_supported,
        EXISTS (SELECT 1 FROM public.mandat2027_paniers_communes b WHERE b.proposition_id = p.id AND b.commune = trim(p_commune) AND b.thematique = trim(p_thematique)) AS in_my_commune_basket,
        (SELECT b.rang FROM public.mandat2027_paniers_communes b WHERE b.proposition_id = p.id AND b.commune = trim(p_commune) AND b.thematique = trim(p_thematique) LIMIT 1) AS my_commune_rang
    FROM public.mandat2027_propositions p
    WHERE p.thematique = trim(p_thematique)
      AND p.statut = 'active'
    ORDER BY soutiens_count DESC, p.created_at ASC;
$$;

CREATE OR REPLACE FUNCTION public.mandat2027_toggle_soutien_p1(
    p_elu_id uuid,
    p_proposition_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_prop public.mandat2027_propositions%ROWTYPE;
    v_exists boolean;
    v_count bigint;
BEGIN
    IF NOT EXISTS (SELECT 1 FROM public.mandat2027_elus WHERE id = p_elu_id) THEN
        RAISE EXCEPTION 'Profil élu introuvable.';
    END IF;

    SELECT * INTO v_prop FROM public.mandat2027_propositions WHERE id = p_proposition_id AND statut = 'active';
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Proposition introuvable ou archivée.';
    END IF;

    SELECT EXISTS (
        SELECT 1 FROM public.mandat2027_soutiens_p1
        WHERE elu_id = p_elu_id AND proposition_id = p_proposition_id
    ) INTO v_exists;

    IF v_exists THEN
        DELETE FROM public.mandat2027_soutiens_p1
        WHERE elu_id = p_elu_id AND proposition_id = p_proposition_id;
    ELSE
        INSERT INTO public.mandat2027_soutiens_p1 (thematique, elu_id, proposition_id)
        VALUES (v_prop.thematique, p_elu_id, p_proposition_id);
    END IF;

    SELECT COUNT(*)::bigint INTO v_count
    FROM public.mandat2027_soutiens_p1
    WHERE proposition_id = p_proposition_id;

    UPDATE public.mandat2027_elus SET last_seen_at = now() WHERE id = p_elu_id;

    RETURN jsonb_build_object(
        'i_supported', NOT v_exists,
        'soutiens_count', v_count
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
    v_phase integer;
BEGIN
    v_phase := public.mandat2027_resolve_phase(trim(p_thematique));
    IF v_phase <> 1 THEN
        RAISE EXCEPTION 'La boîte à idées (Étape 1) n''est plus ouverte pour cette thématique.';
    END IF;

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
      AND thematique = trim(p_thematique)
      AND statut = 'active';

    IF v_count >= 3 THEN
        RAISE EXCEPTION 'Vous avez déjà atteint le maximum de 3 propositions pour cette thématique.';
    END IF;

    IF trim(coalesce(p_intitule, '')) = '' OR trim(coalesce(p_description, '')) = '' OR trim(coalesce(p_besoin_publics, '')) = '' THEN
        RAISE EXCEPTION 'Les champs obligatoires de la proposition doivent être renseignés.';
    END IF;

    INSERT INTO public.mandat2027_propositions (
        commune, thematique, elu_id, auteur_nom, intitule, description,
        besoin_publics, portee_communes, communes_concernees,
        cout_investissement, cout_fonctionnement, financements,
        acteurs_associer, acteurs_autres, echeance, indicateurs, statut
    )
    VALUES (
        v_elu.commune, trim(p_thematique), p_elu_id, v_elu.prenom || ' ' || v_elu.nom,
        left(trim(p_intitule), 120), trim(p_description), trim(p_besoin_publics),
        p_portee_communes, COALESCE(p_communes_concernees, '{}'),
        p_cout_investissement, p_cout_fonctionnement, trim(coalesce(p_financements, '')),
        COALESCE(p_acteurs_associer, '{}'), trim(coalesce(p_acteurs_autres, '')),
        p_echeance, trim(coalesce(p_indicateurs, '')), 'active'
    )
    RETURNING id, created_at INTO v_id, v_created;

    UPDATE public.mandat2027_elus SET last_seen_at = now() WHERE id = p_elu_id;

    RETURN jsonb_build_object('id', v_id, 'created_at', v_created);
END;
$$;

CREATE OR REPLACE FUNCTION public.mandat2027_verify_commune_code(
    p_commune text,
    p_code text
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.mandat2027_commune_codes c
        WHERE c.commune = trim(p_commune)
          AND upper(trim(c.code_acces)) = upper(trim(coalesce(p_code, '')))
    );
$$;

CREATE OR REPLACE FUNCTION public.mandat2027_save_commune_basket(
    p_commune text,
    p_thematique text,
    p_code text,
    p_proposition_ids uuid[],
    p_valide_par text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_commune text := trim(coalesce(p_commune, ''));
    v_theme text := trim(coalesce(p_thematique, ''));
    v_ids uuid[] := COALESCE(p_proposition_ids, '{}');
    v_phase integer;
    v_pid uuid;
    v_idx integer := 0;
    v_seen uuid[] := '{}';
BEGIN
    v_phase := public.mandat2027_resolve_phase(v_theme);
    IF v_phase <> 2 THEN
        RAISE EXCEPTION 'La consolidation communale (Étape 2) n''est pas ouverte pour cette thématique.';
    END IF;

    IF v_commune = '' THEN
        RAISE EXCEPTION 'Commune manquante.';
    END IF;

    IF cardinality(v_ids) > 3 THEN
        RAISE EXCEPTION 'Un panier communal ne peut contenir plus de 3 propositions.';
    END IF;

    FOREACH v_pid IN ARRAY v_ids LOOP
        IF v_pid = ANY(v_seen) THEN
            RAISE EXCEPTION 'Une même proposition ne peut pas figurer deux fois dans le panier.';
        END IF;
        IF NOT EXISTS (
            SELECT 1 FROM public.mandat2027_propositions p
            WHERE p.id = v_pid AND p.thematique = v_theme AND p.statut = 'active'
        ) THEN
            RAISE EXCEPTION 'Proposition invalide ou n''appartenant pas à cette thématique.';
        END IF;
        v_seen := array_append(v_seen, v_pid);
    END LOOP;

    DELETE FROM public.mandat2027_paniers_communes
    WHERE commune = v_commune AND thematique = v_theme;

    FOREACH v_pid IN ARRAY v_ids LOOP
        v_idx := v_idx + 1;
        INSERT INTO public.mandat2027_paniers_communes (commune, thematique, proposition_id, rang, valide_par, updated_at)
        VALUES (v_commune, v_theme, v_pid, v_idx, trim(coalesce(p_valide_par, '')), now());
    END LOOP;

    RETURN jsonb_build_object(
        'commune', v_commune,
        'thematique', v_theme,
        'saved_count', v_idx
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.mandat2027_get_commission_session(
    p_thematique text,
    p_elu_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_cfg public.mandat2027_config%ROWTYPE;
    v_theme text := trim(coalesce(p_thematique, ''));
    v_items jsonb;
BEGIN
    SELECT * INTO v_cfg FROM public.mandat2027_config WHERE id = 'global';

    SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb)
    INTO v_items
    FROM (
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
            COALESCE((
                SELECT COUNT(*)::bigint
                FROM public.mandat2027_paniers_communes b
                WHERE b.proposition_id = p.id
            ), 0) AS communes_count,
            COALESCE((
                SELECT array_agg(b.commune ORDER BY b.rang ASC, b.commune ASC)
                FROM public.mandat2027_paniers_communes b
                WHERE b.proposition_id = p.id
            ), '{}'::text[]) AS communes_list,
            COALESCE((
                SELECT COUNT(*)::bigint
                FROM public.mandat2027_paniers_communes b
                WHERE b.proposition_id = p.id AND b.rang = 1
            ), 0) AS rang1_count,
            COALESCE((
                SELECT COUNT(*)::bigint
                FROM public.mandat2027_soutiens_p1 s
                WHERE s.proposition_id = p.id
            ), 0) AS soutiens_p1_count,
            COALESCE((
                SELECT COUNT(*)::bigint
                FROM public.mandat2027_votes_commission vc
                WHERE vc.proposition_id = p.id AND vc.vote = 'pour'
            ), 0) AS smart_pour,
            COALESCE((
                SELECT COUNT(*)::bigint
                FROM public.mandat2027_votes_commission vc
                WHERE vc.proposition_id = p.id AND vc.vote = 'contre'
            ), 0) AS smart_contre,
            COALESCE((
                SELECT COUNT(*)::bigint
                FROM public.mandat2027_votes_commission vc
                WHERE vc.proposition_id = p.id AND vc.vote = 'abstention'
            ), 0) AS smart_abstention,
            (
                SELECT vc.vote
                FROM public.mandat2027_votes_commission vc
                WHERE vc.proposition_id = p.id AND vc.elu_id = p_elu_id
                LIMIT 1
            ) AS my_vote,
            COALESCE(a.retenue_top3, false) AS retenue_top3,
            a.rang_commission,
            COALESCE(a.est_competence, '') AS est_competence,
            COALESCE(a.enjeux_servis, '{}'::text[]) AS enjeux_servis,
            COALESCE(a.coherent_financier, '') AS coherent_financier,
            COALESCE(a.decision, '') AS decision,
            COALESCE(a.indicateurs_valides, '') AS indicateurs_valides,
            a.voix_pour_manuel,
            a.voix_contre_manuel,
            a.voix_abstention_manuel
        FROM public.mandat2027_propositions p
        LEFT JOIN public.mandat2027_arbitrages_commission a ON a.proposition_id = p.id
        WHERE p.thematique = v_theme
          AND p.statut = 'active'
        ORDER BY communes_count DESC, rang1_count DESC, soutiens_p1_count DESC, p.created_at ASC
    ) t;

    RETURN jsonb_build_object(
        'phase', v_phase,
        'live_open', (v_phase = 3) AND COALESCE(v_cfg.commission_live_open, false) AND v_cfg.commission_live_theme = v_theme,
        'live_theme', v_cfg.commission_live_theme,
        'items', v_items
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.mandat2027_cast_commission_vote(
    p_elu_id uuid,
    p_proposition_id uuid,
    p_vote text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_cfg public.mandat2027_config%ROWTYPE;
    v_prop public.mandat2027_propositions%ROWTYPE;
    v_phase integer;
    v_pour bigint;
    v_contre bigint;
    v_abst bigint;
BEGIN
    IF p_vote NOT IN ('pour', 'contre', 'abstention') THEN
        RAISE EXCEPTION 'Vote invalide.';
    END IF;

    IF NOT EXISTS (SELECT 1 FROM public.mandat2027_elus WHERE id = p_elu_id) THEN
        RAISE EXCEPTION 'Profil élu introuvable.';
    END IF;

    SELECT * INTO v_prop FROM public.mandat2027_propositions WHERE id = p_proposition_id AND statut = 'active';
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Proposition introuvable.';
    END IF;

    v_phase := public.mandat2027_resolve_phase(v_prop.thematique);
    SELECT * INTO v_cfg FROM public.mandat2027_config WHERE id = 'global';

    IF v_phase <> 3 OR NOT (COALESCE(v_cfg.commission_live_open, false) AND v_cfg.commission_live_theme = v_prop.thematique) THEN
        RAISE EXCEPTION 'Le vote en direct n''est pas ouvert pour cette commission.';
    END IF;

    INSERT INTO public.mandat2027_votes_commission (thematique, proposition_id, elu_id, vote, updated_at)
    VALUES (v_prop.thematique, p_proposition_id, p_elu_id, p_vote, now())
    ON CONFLICT (elu_id, proposition_id)
    DO UPDATE SET vote = EXCLUDED.vote, updated_at = now();

    UPDATE public.mandat2027_elus SET last_seen_at = now() WHERE id = p_elu_id;

    SELECT
        COUNT(*) FILTER (WHERE vote = 'pour')::bigint,
        COUNT(*) FILTER (WHERE vote = 'contre')::bigint,
        COUNT(*) FILTER (WHERE vote = 'abstention')::bigint
    INTO v_pour, v_contre, v_abst
    FROM public.mandat2027_votes_commission
    WHERE proposition_id = p_proposition_id;

    RETURN jsonb_build_object(
        'my_vote', p_vote,
        'smart_pour', v_pour,
        'smart_contre', v_contre,
        'smart_abstention', v_abst
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.mandat2027_get_my_summary(
    p_commune text,
    p_elu_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_props jsonb;
    v_basket jsonb;
BEGIN
    SELECT COALESCE(jsonb_agg(row_to_json(t) ORDER BY t.thematique, t.created_at), '[]'::jsonb)
    INTO v_props
    FROM (
        SELECT
            p.id, p.thematique, p.intitule, p.echeance, p.cout_investissement, p.created_at,
            (SELECT COUNT(*)::bigint FROM public.mandat2027_soutiens_p1 s WHERE s.proposition_id = p.id) AS soutiens_count,
            (SELECT COUNT(*)::bigint FROM public.mandat2027_paniers_communes b WHERE b.proposition_id = p.id) AS communes_count
        FROM public.mandat2027_propositions p
        WHERE p.commune = trim(p_commune)
          AND p.elu_id = p_elu_id
          AND p.statut = 'active'
    ) t;

    SELECT COALESCE(jsonb_agg(row_to_json(t) ORDER BY t.thematique, t.rang), '[]'::jsonb)
    INTO v_basket
    FROM (
        SELECT b.thematique, b.rang, b.proposition_id, p.intitule, b.valide_par
        FROM public.mandat2027_paniers_communes b
        JOIN public.mandat2027_propositions p ON p.id = b.proposition_id
        WHERE b.commune = trim(p_commune)
          AND p.statut = 'active'
    ) t;

    RETURN jsonb_build_object(
        'propositions', v_props,
        'basket', v_basket
    );
END;
$$;

-- Fusion sécurisée des doublons côté Admin (sans aucune suppression)
CREATE OR REPLACE FUNCTION public.mandat2027_admin_merge_propositions(
    p_target_id uuid,
    p_source_ids uuid[]
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
    v_target public.mandat2027_propositions%ROWTYPE;
    v_sid uuid;
    v_src public.mandat2027_propositions%ROWTYPE;
    v_merged_count integer := 0;
    v_basket record;
BEGIN
    IF v_email NOT IN ('admin2@ccmvr.fr', 'admin@ccmvr.fr') THEN
        RAISE EXCEPTION 'Accès administrateur requis.';
    END IF;

    SELECT * INTO v_target FROM public.mandat2027_propositions WHERE id = p_target_id AND statut = 'active';
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Proposition cible introuvable ou non active.';
    END IF;

    FOREACH v_sid IN ARRAY COALESCE(p_source_ids, '{}') LOOP
        IF v_sid = p_target_id THEN
            CONTINUE;
        END IF;

        SELECT * INTO v_src FROM public.mandat2027_propositions WHERE id = v_sid AND statut = 'active';
        IF NOT FOUND THEN
            CONTINUE;
        END IF;

        IF v_src.thematique <> v_target.thematique THEN
            RAISE EXCEPTION 'Impossible de fusionner des propositions de thématiques différentes.';
        END IF;

        -- 1. Transférer les soutiens P1 vers la cible sans doublon
        INSERT INTO public.mandat2027_soutiens_p1 (thematique, elu_id, proposition_id, created_at)
        SELECT v_target.thematique, s.elu_id, p_target_id, s.created_at
        FROM public.mandat2027_soutiens_p1 s
        WHERE s.proposition_id = v_sid
        ON CONFLICT (elu_id, proposition_id) DO NOTHING;

        -- 2. Réaffecter les paniers communaux vers la cible (si la commune n'a pas déjà la cible)
        FOR v_basket IN
            SELECT id, commune, thematique
            FROM public.mandat2027_paniers_communes
            WHERE proposition_id = v_sid
        LOOP
            IF EXISTS (
                SELECT 1 FROM public.mandat2027_paniers_communes
                WHERE commune = v_basket.commune AND thematique = v_basket.thematique AND proposition_id = p_target_id
            ) THEN
                DELETE FROM public.mandat2027_paniers_communes WHERE id = v_basket.id;
            ELSE
                UPDATE public.mandat2027_paniers_communes SET proposition_id = p_target_id WHERE id = v_basket.id;
            END IF;
        END LOOP;

        -- 3. Transférer les votes commission sans doublon
        INSERT INTO public.mandat2027_votes_commission (thematique, proposition_id, elu_id, vote, updated_at)
        SELECT v_target.thematique, p_target_id, vc.elu_id, vc.vote, vc.updated_at
        FROM public.mandat2027_votes_commission vc
        WHERE vc.proposition_id = v_sid
        ON CONFLICT (elu_id, proposition_id) DO NOTHING;

        -- 4. Marquer la source comme fusionnée (conservation historique)
        UPDATE public.mandat2027_propositions
        SET statut = 'fusionnee', merged_into_id = p_target_id
        WHERE id = v_sid;

        v_merged_count := v_merged_count + 1;
    END LOOP;

    RETURN jsonb_build_object('merged_count', v_merged_count, 'target_id', p_target_id);
END;
$$;

-- Saisie ou correction d'un panier communal côté Admin (plan B « mairie par mail »)
CREATE OR REPLACE FUNCTION public.mandat2027_admin_save_commune_basket(
    p_commune text,
    p_thematique text,
    p_proposition_ids uuid[],
    p_valide_par text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
    v_commune text := trim(coalesce(p_commune, ''));
    v_theme text := trim(coalesce(p_thematique, ''));
    v_ids uuid[] := COALESCE(p_proposition_ids, '{}');
    v_pid uuid;
    v_idx integer := 0;
    v_seen uuid[] := '{}';
BEGIN
    IF v_email NOT IN ('admin2@ccmvr.fr', 'admin@ccmvr.fr') THEN
        RAISE EXCEPTION 'Accès administrateur requis.';
    END IF;

    IF v_commune = '' OR v_theme = '' THEN
        RAISE EXCEPTION 'Commune et thématique requises.';
    END IF;

    IF cardinality(v_ids) > 3 THEN
        RAISE EXCEPTION 'Un panier communal ne peut contenir plus de 3 propositions.';
    END IF;

    FOREACH v_pid IN ARRAY v_ids LOOP
        IF v_pid = ANY(v_seen) THEN
            RAISE EXCEPTION 'Une même proposition ne peut pas figurer deux fois dans le panier.';
        END IF;
        IF NOT EXISTS (
            SELECT 1 FROM public.mandat2027_propositions p
            WHERE p.id = v_pid AND p.thematique = v_theme AND p.statut = 'active'
        ) THEN
            RAISE EXCEPTION 'Proposition invalide ou n''appartenant pas à cette thématique.';
        END IF;
        v_seen := array_append(v_seen, v_pid);
    END LOOP;

    DELETE FROM public.mandat2027_paniers_communes
    WHERE commune = v_commune AND thematique = v_theme;

    FOREACH v_pid IN ARRAY v_ids LOOP
        v_idx := v_idx + 1;
        INSERT INTO public.mandat2027_paniers_communes (commune, thematique, proposition_id, rang, valide_par, updated_at)
        VALUES (v_commune, v_theme, v_pid, v_idx, trim(coalesce(p_valide_par, 'Saisie Admin')), now());
    END LOOP;

    RETURN jsonb_build_object(
        'commune', v_commune,
        'thematique', v_theme,
        'saved_count', v_idx
    );
END;
$$;

-- Permissions d'exécution
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mandat2027_resolve_phase(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mandat2027_get_phases_state() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mandat2027_get_elus_commune(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mandat2027_upsert_elu(text, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mandat2027_get_user_overview(text, uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mandat2027_get_phase1_mine(text, text, uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mandat2027_get_territory_catalog(text, uuid, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mandat2027_toggle_soutien_p1(uuid, uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mandat2027_add_proposition(text, text, uuid, text, text, text, text, text[], text, text, text, text[], text, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mandat2027_verify_commune_code(text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mandat2027_save_commune_basket(text, text, text, uuid[], text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mandat2027_get_commission_session(text, uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mandat2027_cast_commission_vote(uuid, uuid, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mandat2027_get_my_summary(text, uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mandat2027_admin_merge_propositions(uuid, uuid[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.mandat2027_admin_save_commune_basket(text, text, uuid[], text) TO authenticated;

-- ============================================================================
-- 5. ÉVOLUTIONS v3 : Cloisonnement strict, Animateurs, Codes Commissions & Tests
-- ============================================================================

-- 5.1 Colonnes additives is_test et métadonnées d'animation
ALTER TABLE public.mandat2027_elus ADD COLUMN IF NOT EXISTS is_test boolean NOT NULL DEFAULT false;
ALTER TABLE public.mandat2027_propositions ADD COLUMN IF NOT EXISTS is_test boolean NOT NULL DEFAULT false;
ALTER TABLE public.mandat2027_propositions ALTER COLUMN elu_id DROP NOT NULL;
ALTER TABLE public.mandat2027_propositions ADD COLUMN IF NOT EXISTS origine_phase integer NOT NULL DEFAULT 1;
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'mandat2027_propositions_origine_phase_check') THEN
        ALTER TABLE public.mandat2027_propositions ADD CONSTRAINT mandat2027_propositions_origine_phase_check CHECK (origine_phase BETWEEN 1 AND 3);
    END IF;
END $$;
ALTER TABLE public.mandat2027_propositions ADD COLUMN IF NOT EXISTS voix_commune_assemblee integer;
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'mandat2027_propositions_voix_commune_check') THEN
        ALTER TABLE public.mandat2027_propositions ADD CONSTRAINT mandat2027_propositions_voix_commune_check CHECK (voix_commune_assemblee IS NULL OR voix_commune_assemblee >= 0);
    END IF;
END $$;

ALTER TABLE public.mandat2027_votes ADD COLUMN IF NOT EXISTS is_test boolean NOT NULL DEFAULT false;
ALTER TABLE public.mandat2027_soutiens_p1 ADD COLUMN IF NOT EXISTS is_test boolean NOT NULL DEFAULT false;
ALTER TABLE public.mandat2027_paniers_communes ADD COLUMN IF NOT EXISTS is_test boolean NOT NULL DEFAULT false;
ALTER TABLE public.mandat2027_votes_commission ADD COLUMN IF NOT EXISTS is_test boolean NOT NULL DEFAULT false;
ALTER TABLE public.mandat2027_arbitrages_commission ADD COLUMN IF NOT EXISTS is_test boolean NOT NULL DEFAULT false;

-- Index partiels pour purge rapide des données de test
CREATE INDEX IF NOT EXISTS idx_mandat2027_elus_is_test ON public.mandat2027_elus (id) WHERE is_test = true;
CREATE INDEX IF NOT EXISTS idx_mandat2027_props_is_test ON public.mandat2027_propositions (id) WHERE is_test = true;
CREATE INDEX IF NOT EXISTS idx_mandat2027_paniers_is_test ON public.mandat2027_paniers_communes (id) WHERE is_test = true;
CREATE INDEX IF NOT EXISTS idx_mandat2027_arb_is_test ON public.mandat2027_arbitrages_commission (proposition_id) WHERE is_test = true;

-- 5.2 Table des codes d'accès des 12 commissions EPCI (Étape 3)
CREATE TABLE IF NOT EXISTS public.mandat2027_commission_codes (
    thematique text PRIMARY KEY,
    code_acces text NOT NULL,
    updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.mandat2027_commission_codes (thematique, code_acces) VALUES
    ('eau_assainissement', 'EPCI-' || upper(substr(encode(gen_random_bytes(4), 'hex'), 1, 6))),
    ('environnement_energie', 'EPCI-' || upper(substr(encode(gen_random_bytes(4), 'hex'), 1, 6))),
    ('enfance_jeunesse_solidarite', 'EPCI-' || upper(substr(encode(gen_random_bytes(4), 'hex'), 1, 6))),
    ('sport_culture', 'EPCI-' || upper(substr(encode(gen_random_bytes(4), 'hex'), 1, 6))),
    ('mobilite', 'EPCI-' || upper(substr(encode(gen_random_bytes(4), 'hex'), 1, 6))),
    ('economie', 'EPCI-' || upper(substr(encode(gen_random_bytes(4), 'hex'), 1, 6))),
    ('tourisme', 'EPCI-' || upper(substr(encode(gen_random_bytes(4), 'hex'), 1, 6))),
    ('gemapi', 'EPCI-' || upper(substr(encode(gen_random_bytes(4), 'hex'), 1, 6))),
    ('batiment_travaux', 'EPCI-' || upper(substr(encode(gen_random_bytes(4), 'hex'), 1, 6))),
    ('dechets', 'EPCI-' || upper(substr(encode(gen_random_bytes(4), 'hex'), 1, 6))),
    ('cooperation_mutualisation', 'EPCI-' || upper(substr(encode(gen_random_bytes(4), 'hex'), 1, 6))),
    ('logement_pvd', 'EPCI-' || upper(substr(encode(gen_random_bytes(4), 'hex'), 1, 6)))
ON CONFLICT (thematique) DO NOTHING;

ALTER TABLE public.mandat2027_commission_codes ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'mandat2027_commission_codes' AND policyname = 'mandat2027_admin_all_commission_codes'
    ) THEN
        CREATE POLICY mandat2027_admin_all_commission_codes
        ON public.mandat2027_commission_codes
        FOR ALL TO authenticated
        USING (lower(coalesce((select auth.jwt()) ->> 'email', '')) IN ('admin2@ccmvr.fr', 'admin@ccmvr.fr'))
        WITH CHECK (lower(coalesce((select auth.jwt()) ->> 'email', '')) IN ('admin2@ccmvr.fr', 'admin@ccmvr.fr'));
    END IF;
END $$;

-- 5.3 Verrouillage de l'ancien catalogue territorial global (zéro fuite inter-élus / inter-communes)
REVOKE EXECUTE ON FUNCTION public.mandat2027_get_territory_catalog(text, uuid, text) FROM PUBLIC, anon, authenticated;
CREATE OR REPLACE FUNCTION public.mandat2027_get_territory_catalog(
    p_thematique text,
    p_elu_id uuid,
    p_commune text
)
RETURNS TABLE (
    id uuid, intitule text, description text, besoin_publics text, portee_communes text,
    communes_concernees text[], cout_investissement text, cout_fonctionnement text, financements text,
    acteurs_associer text[], acteurs_autres text, echeance text, indicateurs text, created_at timestamptz,
    is_mine boolean, soutiens_count bigint, i_supported boolean, in_my_commune_basket boolean, my_commune_rang integer
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    RAISE EXCEPTION 'Accès au catalogue global désactivé : utilisez l''accès communal (Étape 2) ou commission (Étape 3).';
END;
$$;
REVOKE EXECUTE ON FUNCTION public.mandat2027_get_territory_catalog(text, uuid, text) FROM PUBLIC, anon, authenticated;

-- 5.4 Mise à jour de mandat2027_get_user_overview & mandat2027_get_my_summary sans fuite
CREATE OR REPLACE FUNCTION public.mandat2027_get_user_overview(
    p_commune text,
    p_elu_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_phases jsonb;
    v_overview jsonb;
    v_themes text[] := ARRAY[
        'eau_assainissement', 'environnement_energie', 'enfance_jeunesse_solidarite',
        'sport_culture', 'mobilite', 'economie', 'tourisme', 'gemapi',
        'batiment_travaux', 'dechets', 'cooperation_mutualisation', 'logement_pvd'
    ];
BEGIN
    v_phases := public.mandat2027_get_phases_state();

    SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb)
    INTO v_overview
    FROM (
        SELECT
            th AS thematique,
            public.mandat2027_resolve_phase(th) AS phase,
            (
                SELECT COUNT(*)::bigint
                FROM public.mandat2027_propositions p
                WHERE p.thematique = th AND p.elu_id = p_elu_id AND p.statut = 'active'
            ) AS my_propositions_count,
            CASE
                WHEN public.mandat2027_resolve_phase(th) = 1 THEN 0::bigint
                WHEN public.mandat2027_resolve_phase(th) = 2 THEN (
                    SELECT COUNT(*)::bigint
                    FROM public.mandat2027_propositions p
                    WHERE p.thematique = th AND p.commune = trim(p_commune) AND p.statut = 'active'
                )
                ELSE (
                    SELECT COUNT(*)::bigint
                    FROM public.mandat2027_propositions p
                    WHERE p.thematique = th AND p.statut = 'active'
                      AND (
                          EXISTS (SELECT 1 FROM public.mandat2027_paniers_communes b WHERE b.proposition_id = p.id)
                          OR p.origine_phase = 3
                      )
                )
            END AS territory_propositions_count,
            (
                SELECT COUNT(*)::bigint
                FROM public.mandat2027_paniers_communes b
                WHERE b.thematique = th AND b.commune = trim(p_commune)
            ) AS commune_basket_count,
            (
                SELECT COUNT(*)::bigint
                FROM public.mandat2027_arbitrages_commission a
                WHERE a.thematique = th AND a.retenue_top3 = true
            ) AS commission_top3_count
        FROM unnest(v_themes) AS th
    ) t;

    RETURN jsonb_build_object(
        'phases', v_phases,
        'overview', v_overview
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.mandat2027_get_my_summary(
    p_commune text,
    p_elu_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_props jsonb;
    v_basket jsonb;
BEGIN
    SELECT COALESCE(jsonb_agg(row_to_json(t) ORDER BY t.thematique, t.created_at), '[]'::jsonb)
    INTO v_props
    FROM (
        SELECT
            p.id, p.thematique, p.intitule, p.echeance, p.cout_investissement, p.created_at,
            0::bigint AS soutiens_count,
            CASE
                WHEN public.mandat2027_resolve_phase(p.thematique) >= 2 THEN
                    (SELECT COUNT(*)::bigint FROM public.mandat2027_paniers_communes b WHERE b.proposition_id = p.id AND b.commune = trim(p_commune))
                ELSE 0::bigint
            END AS communes_count
        FROM public.mandat2027_propositions p
        WHERE p.commune = trim(p_commune)
          AND p.elu_id = p_elu_id
          AND p.statut = 'active'
    ) t;

    SELECT COALESCE(jsonb_agg(row_to_json(t) ORDER BY t.thematique, t.rang), '[]'::jsonb)
    INTO v_basket
    FROM (
        SELECT b.thematique, b.rang, b.proposition_id, p.intitule, b.valide_par
        FROM public.mandat2027_paniers_communes b
        JOIN public.mandat2027_propositions p ON p.id = b.proposition_id
        WHERE b.commune = trim(p_commune)
          AND p.statut = 'active'
          AND public.mandat2027_resolve_phase(b.thematique) >= 2
    ) t;

    RETURN jsonb_build_object(
        'propositions', v_props,
        'basket', v_basket
    );
END;
$$;

-- 5.5 RPC Étape 2 : Cloisonnement strict par commune + code communal + anonymat + votes & fusion
CREATE OR REPLACE FUNCTION public.mandat2027_get_commune_phase2_catalog(
    p_commune text,
    p_thematique text,
    p_code text
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_commune text := trim(coalesce(p_commune, ''));
    v_theme text := trim(coalesce(p_thematique, ''));
    v_items jsonb;
    v_valide_par text;
BEGIN
    IF public.mandat2027_resolve_phase(v_theme) <> 2 THEN
        RAISE EXCEPTION 'La consolidation communale (Étape 2) n''est pas ouverte pour cette thématique.';
    END IF;

    IF NOT public.mandat2027_verify_commune_code(v_commune, p_code) THEN
        RAISE EXCEPTION 'Code d''accès communal invalide pour %.', v_commune;
    END IF;

    SELECT b.valide_par INTO v_valide_par
    FROM public.mandat2027_paniers_communes b
    WHERE b.commune = v_commune AND b.thematique = v_theme
    ORDER BY b.rang ASC
    LIMIT 1;

    SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb)
    INTO v_items
    FROM (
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
            p.origine_phase,
            p.voix_commune_assemblee,
            EXISTS (
                SELECT 1 FROM public.mandat2027_paniers_communes b
                WHERE b.proposition_id = p.id AND b.commune = v_commune AND b.thematique = v_theme
            ) AS in_my_commune_basket,
            (
                SELECT b.rang FROM public.mandat2027_paniers_communes b
                WHERE b.proposition_id = p.id AND b.commune = v_commune AND b.thematique = v_theme
                LIMIT 1
            ) AS my_commune_rang
        FROM public.mandat2027_propositions p
        WHERE p.commune = v_commune
          AND p.thematique = v_theme
          AND p.statut = 'active'
        ORDER BY COALESCE(p.voix_commune_assemblee, 0) DESC, p.created_at ASC
    ) t;

    RETURN jsonb_build_object(
        'commune', v_commune,
        'thematique', v_theme,
        'valide_par', COALESCE(v_valide_par, ''),
        'items', v_items
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.mandat2027_commune_set_votes(
    p_commune text,
    p_thematique text,
    p_code text,
    p_proposition_id uuid,
    p_voix integer
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_commune text := trim(coalesce(p_commune, ''));
    v_theme text := trim(coalesce(p_thematique, ''));
BEGIN
    IF public.mandat2027_resolve_phase(v_theme) <> 2 THEN
        RAISE EXCEPTION 'La consolidation communale (Étape 2) n''est pas ouverte pour cette thématique.';
    END IF;
    IF NOT public.mandat2027_verify_commune_code(v_commune, p_code) THEN
        RAISE EXCEPTION 'Code d''accès communal invalide.';
    END IF;
    IF p_voix IS NOT NULL AND p_voix < 0 THEN
        RAISE EXCEPTION 'Le nombre de voix doit être positif ou nul.';
    END IF;

    UPDATE public.mandat2027_propositions
    SET voix_commune_assemblee = p_voix
    WHERE id = p_proposition_id
      AND commune = v_commune
      AND thematique = v_theme
      AND statut = 'active';

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Proposition introuvable pour cette commune et cette thématique.';
    END IF;

    RETURN jsonb_build_object('id', p_proposition_id, 'voix_commune_assemblee', p_voix);
END;
$$;

CREATE OR REPLACE FUNCTION public.mandat2027_commune_create_or_merge_action(
    p_commune text,
    p_thematique text,
    p_code text,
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
    p_indicateurs text,
    p_voix_assemblee integer DEFAULT NULL,
    p_source_ids uuid[] DEFAULT '{}'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_commune text := trim(coalesce(p_commune, ''));
    v_theme text := trim(coalesce(p_thematique, ''));
    v_sources uuid[] := COALESCE(p_source_ids, '{}');
    v_sid uuid;
    v_new_id uuid;
    v_merged_count integer := 0;
    v_basket record;
BEGIN
    IF public.mandat2027_resolve_phase(v_theme) <> 2 THEN
        RAISE EXCEPTION 'La consolidation communale (Étape 2) n''est pas ouverte pour cette thématique.';
    END IF;
    IF NOT public.mandat2027_verify_commune_code(v_commune, p_code) THEN
        RAISE EXCEPTION 'Code d''accès communal invalide.';
    END IF;
    IF trim(coalesce(p_intitule, '')) = '' OR trim(coalesce(p_description, '')) = '' OR trim(coalesce(p_besoin_publics, '')) = '' THEN
        RAISE EXCEPTION 'Les champs obligatoires doivent être renseignés.';
    END IF;

    FOREACH v_sid IN ARRAY v_sources LOOP
        IF NOT EXISTS (
            SELECT 1 FROM public.mandat2027_propositions p
            WHERE p.id = v_sid AND p.commune = v_commune AND p.thematique = v_theme AND p.statut = 'active'
        ) THEN
            RAISE EXCEPTION 'Une proposition source à fusionner est invalide pour cette commune.';
        END IF;
    END LOOP;

    INSERT INTO public.mandat2027_propositions (
        commune, thematique, elu_id, auteur_nom, intitule, description,
        besoin_publics, portee_communes, communes_concernees,
        cout_investissement, cout_fonctionnement, financements,
        acteurs_associer, acteurs_autres, echeance, indicateurs,
        statut, origine_phase, voix_commune_assemblee
    )
    VALUES (
        v_commune, v_theme, p_elu_id, 'Conseil municipal (' || v_commune || ')',
        left(trim(p_intitule), 120), trim(p_description), trim(p_besoin_publics),
        COALESCE(NULLIF(p_portee_communes, ''), 'notre_commune'), COALESCE(p_communes_concernees, ARRAY[v_commune]),
        COALESCE(NULLIF(p_cout_investissement, ''), 'Je ne sais pas'), COALESCE(NULLIF(p_cout_fonctionnement, ''), 'Je ne sais pas'),
        trim(coalesce(p_financements, '')), COALESCE(p_acteurs_associer, '{}'), trim(coalesce(p_acteurs_autres, '')),
        COALESCE(NULLIF(p_echeance, ''), 'Milieu de mandat (2028-2029)'), trim(coalesce(p_indicateurs, '')),
        'active', 2, p_voix_assemblee
    )
    RETURNING id INTO v_new_id;

    FOREACH v_sid IN ARRAY v_sources LOOP
        FOR v_basket IN
            SELECT id, commune, thematique
            FROM public.mandat2027_paniers_communes
            WHERE proposition_id = v_sid AND commune = v_commune AND thematique = v_theme
        LOOP
            IF EXISTS (
                SELECT 1 FROM public.mandat2027_paniers_communes
                WHERE commune = v_basket.commune AND thematique = v_basket.thematique AND proposition_id = v_new_id
            ) THEN
                DELETE FROM public.mandat2027_paniers_communes WHERE id = v_basket.id;
            ELSE
                UPDATE public.mandat2027_paniers_communes SET proposition_id = v_new_id WHERE id = v_basket.id;
            END IF;
        END LOOP;

        UPDATE public.mandat2027_propositions
        SET statut = 'fusionnee', merged_into_id = v_new_id
        WHERE id = v_sid;

        v_merged_count := v_merged_count + 1;
    END LOOP;

    RETURN jsonb_build_object('id', v_new_id, 'merged_count', v_merged_count);
END;
$$;

-- Mise à jour de save_commune_basket : exige le code communal ET des idées de cette commune
CREATE OR REPLACE FUNCTION public.mandat2027_save_commune_basket(
    p_commune text,
    p_thematique text,
    p_code text,
    p_proposition_ids uuid[],
    p_valide_par text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_commune text := trim(coalesce(p_commune, ''));
    v_theme text := trim(coalesce(p_thematique, ''));
    v_ids uuid[] := COALESCE(p_proposition_ids, '{}');
    v_phase integer;
    v_pid uuid;
    v_idx integer := 0;
    v_seen uuid[] := '{}';
BEGIN
    v_phase := public.mandat2027_resolve_phase(v_theme);
    IF v_phase <> 2 THEN
        RAISE EXCEPTION 'La consolidation communale (Étape 2) n''est pas ouverte pour cette thématique.';
    END IF;

    IF v_commune = '' THEN
        RAISE EXCEPTION 'Commune manquante.';
    END IF;

    IF NOT public.mandat2027_verify_commune_code(v_commune, p_code) THEN
        RAISE EXCEPTION 'Code d''accès communal invalide pour %.', v_commune;
    END IF;

    IF cardinality(v_ids) > 3 THEN
        RAISE EXCEPTION 'Un panier communal ne peut contenir plus de 3 propositions.';
    END IF;

    FOREACH v_pid IN ARRAY v_ids LOOP
        IF v_pid = ANY(v_seen) THEN
            RAISE EXCEPTION 'Une même proposition ne peut pas figurer deux fois dans le panier.';
        END IF;
        IF NOT EXISTS (
            SELECT 1 FROM public.mandat2027_propositions p
            WHERE p.id = v_pid AND p.commune = v_commune AND p.thematique = v_theme AND p.statut = 'active'
        ) THEN
            RAISE EXCEPTION 'Proposition invalide ou n''appartenant pas à cette commune / thématique.';
        END IF;
        v_seen := array_append(v_seen, v_pid);
    END LOOP;

    DELETE FROM public.mandat2027_paniers_communes
    WHERE commune = v_commune AND thematique = v_theme;

    FOREACH v_pid IN ARRAY v_ids LOOP
        v_idx := v_idx + 1;
        INSERT INTO public.mandat2027_paniers_communes (commune, thematique, proposition_id, rang, valide_par, updated_at)
        VALUES (v_commune, v_theme, v_pid, v_idx, trim(coalesce(p_valide_par, '')), now());
    END LOOP;

    RETURN jsonb_build_object(
        'commune', v_commune,
        'thematique', v_theme,
        'saved_count', v_idx
    );
END;
$$;

-- 5.6 RPC Étape 3 : Cloisonnement par commission + code commission + votes & fusion
CREATE OR REPLACE FUNCTION public.mandat2027_verify_commission_code(
    p_thematique text,
    p_code text
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.mandat2027_commission_codes c
        WHERE c.thematique = trim(p_thematique)
          AND upper(trim(c.code_acces)) = upper(trim(coalesce(p_code, '')))
    );
$$;

DROP FUNCTION IF EXISTS public.mandat2027_get_commission_session(text, uuid);
CREATE OR REPLACE FUNCTION public.mandat2027_get_commission_session(
    p_thematique text,
    p_elu_id uuid,
    p_code text
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_cfg public.mandat2027_config%ROWTYPE;
    v_theme text := trim(coalesce(p_thematique, ''));
    v_phase integer;
    v_items jsonb;
BEGIN
    v_phase := public.mandat2027_resolve_phase(v_theme);
    IF v_phase NOT IN (3, 4) THEN
        RAISE EXCEPTION 'La séance de commission EPCI (Étape 3) n''est pas encore ouverte pour cette thématique.';
    END IF;

    IF NOT public.mandat2027_verify_commission_code(v_theme, p_code) THEN
        RAISE EXCEPTION 'Code d''accès de commission invalide.';
    END IF;

    SELECT * INTO v_cfg FROM public.mandat2027_config WHERE id = 'global';

    SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb)
    INTO v_items
    FROM (
        SELECT
            p.id,
            p.commune,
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
            p.origine_phase,
            p.voix_commune_assemblee,
            COALESCE((
                SELECT COUNT(*)::bigint
                FROM public.mandat2027_paniers_communes b
                WHERE b.proposition_id = p.id
            ), 0) AS communes_count,
            COALESCE((
                SELECT array_agg(b.commune || ' (#' || b.rang || ')' ORDER BY b.rang ASC, b.commune ASC)
                FROM public.mandat2027_paniers_communes b
                WHERE b.proposition_id = p.id
            ), '{}'::text[]) AS communes_list,
            COALESCE((
                SELECT COUNT(*)::bigint
                FROM public.mandat2027_paniers_communes b
                WHERE b.proposition_id = p.id AND b.rang = 1
            ), 0) AS rang1_count,
            COALESCE((
                SELECT COUNT(*)::bigint
                FROM public.mandat2027_votes_commission vc
                WHERE vc.proposition_id = p.id AND vc.vote = 'pour'
            ), 0) AS smart_pour,
            COALESCE((
                SELECT COUNT(*)::bigint
                FROM public.mandat2027_votes_commission vc
                WHERE vc.proposition_id = p.id AND vc.vote = 'contre'
            ), 0) AS smart_contre,
            COALESCE((
                SELECT COUNT(*)::bigint
                FROM public.mandat2027_votes_commission vc
                WHERE vc.proposition_id = p.id AND vc.vote = 'abstention'
            ), 0) AS smart_abstention,
            (
                SELECT vc.vote
                FROM public.mandat2027_votes_commission vc
                WHERE vc.proposition_id = p.id AND vc.elu_id = p_elu_id
                LIMIT 1
            ) AS my_vote,
            COALESCE(a.retenue_top3, false) AS retenue_top3,
            a.rang_commission,
            COALESCE(a.est_competence, '') AS est_competence,
            COALESCE(a.enjeux_servis, '{}'::text[]) AS enjeux_servis,
            COALESCE(a.coherent_financier, '') AS coherent_financier,
            COALESCE(a.decision, '') AS decision,
            COALESCE(a.indicateurs_valides, '') AS indicateurs_valides,
            COALESCE(a.commentaire, '') AS commentaire,
            a.voix_pour_manuel,
            a.voix_contre_manuel,
            a.voix_abstention_manuel
        FROM public.mandat2027_propositions p
        LEFT JOIN public.mandat2027_arbitrages_commission a ON a.proposition_id = p.id
        WHERE p.thematique = v_theme
          AND p.statut = 'active'
          AND (
              EXISTS (SELECT 1 FROM public.mandat2027_paniers_communes b WHERE b.proposition_id = p.id)
              OR p.origine_phase = 3
          )
        ORDER BY COALESCE(a.retenue_top3, false) DESC, COALESCE(a.rang_commission, 99) ASC, communes_count DESC, rang1_count DESC, COALESCE(a.voix_pour_manuel, 0) DESC, p.created_at ASC
    ) t;

    RETURN jsonb_build_object(
        'phase', v_phase,
        'live_open', (v_phase = 3) AND COALESCE(v_cfg.commission_live_open, false) AND v_cfg.commission_live_theme = v_theme,
        'live_theme', v_cfg.commission_live_theme,
        'items', v_items
    );
END;
$$;

DROP FUNCTION IF EXISTS public.mandat2027_cast_commission_vote(uuid, uuid, text);
CREATE OR REPLACE FUNCTION public.mandat2027_cast_commission_vote(
    p_elu_id uuid,
    p_proposition_id uuid,
    p_vote text,
    p_code text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_cfg public.mandat2027_config%ROWTYPE;
    v_prop public.mandat2027_propositions%ROWTYPE;
    v_phase integer;
    v_pour bigint;
    v_contre bigint;
    v_abst bigint;
BEGIN
    IF p_vote NOT IN ('pour', 'contre', 'abstention') THEN
        RAISE EXCEPTION 'Vote invalide.';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.mandat2027_elus WHERE id = p_elu_id) THEN
        RAISE EXCEPTION 'Profil élu introuvable.';
    END IF;
    SELECT * INTO v_prop FROM public.mandat2027_propositions WHERE id = p_proposition_id AND statut = 'active';
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Proposition introuvable.';
    END IF;
    IF NOT public.mandat2027_verify_commission_code(v_prop.thematique, p_code) THEN
        RAISE EXCEPTION 'Code d''accès de commission invalide.';
    END IF;

    v_phase := public.mandat2027_resolve_phase(v_prop.thematique);
    SELECT * INTO v_cfg FROM public.mandat2027_config WHERE id = 'global';

    IF v_phase <> 3 OR NOT (COALESCE(v_cfg.commission_live_open, false) AND v_cfg.commission_live_theme = v_prop.thematique) THEN
        RAISE EXCEPTION 'Le vote en direct n''est pas ouvert pour cette commission.';
    END IF;

    INSERT INTO public.mandat2027_votes_commission (thematique, proposition_id, elu_id, vote, updated_at)
    VALUES (v_prop.thematique, p_proposition_id, p_elu_id, p_vote, now())
    ON CONFLICT (elu_id, proposition_id)
    DO UPDATE SET vote = EXCLUDED.vote, updated_at = now();

    UPDATE public.mandat2027_elus SET last_seen_at = now() WHERE id = p_elu_id;

    SELECT
        COUNT(*) FILTER (WHERE vote = 'pour')::bigint,
        COUNT(*) FILTER (WHERE vote = 'contre')::bigint,
        COUNT(*) FILTER (WHERE vote = 'abstention')::bigint
    INTO v_pour, v_contre, v_abst
    FROM public.mandat2027_votes_commission
    WHERE proposition_id = p_proposition_id;

    RETURN jsonb_build_object(
        'my_vote', p_vote,
        'smart_pour', v_pour,
        'smart_contre', v_contre,
        'smart_abstention', v_abst
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.mandat2027_commission_save_arbitrage(
    p_thematique text,
    p_code text,
    p_proposition_id uuid,
    p_voix_pour integer DEFAULT NULL,
    p_voix_contre integer DEFAULT NULL,
    p_voix_abstention integer DEFAULT NULL,
    p_retenue_top3 boolean DEFAULT false,
    p_est_competence text DEFAULT '',
    p_enjeux_servis text[] DEFAULT '{}',
    p_coherent_financier text DEFAULT '',
    p_decision text DEFAULT '',
    p_indicateurs_valides text DEFAULT '',
    p_commentaire text DEFAULT ''
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_theme text := trim(coalesce(p_thematique, ''));
    v_top3_count integer;
    v_existing_rang integer;
    v_next_rang integer;
BEGIN
    IF public.mandat2027_resolve_phase(v_theme) <> 3 THEN
        RAISE EXCEPTION 'La séance de commission EPCI (Étape 3) n''est pas ouverte pour cette thématique.';
    END IF;
    IF NOT public.mandat2027_verify_commission_code(v_theme, p_code) THEN
        RAISE EXCEPTION 'Code d''accès de commission invalide.';
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM public.mandat2027_propositions p
        WHERE p.id = p_proposition_id AND p.thematique = v_theme AND p.statut = 'active'
    ) THEN
        RAISE EXCEPTION 'Proposition introuvable pour cette commission.';
    END IF;

    IF COALESCE(p_retenue_top3, false) THEN
        SELECT COUNT(*)::integer INTO v_top3_count
        FROM public.mandat2027_arbitrages_commission
        WHERE thematique = v_theme AND retenue_top3 = true AND proposition_id <> p_proposition_id;
        IF v_top3_count >= 3 THEN
            RAISE EXCEPTION '3 actions sont déjà retenues dans le Top 3 de cette commission.';
        END IF;

        SELECT rang_commission INTO v_existing_rang
        FROM public.mandat2027_arbitrages_commission
        WHERE proposition_id = p_proposition_id AND retenue_top3 = true;

        IF v_existing_rang IS NOT NULL THEN
            v_next_rang := v_existing_rang;
        ELSE
            SELECT COALESCE(MAX(rang_commission), 0) + 1 INTO v_next_rang
            FROM public.mandat2027_arbitrages_commission
            WHERE thematique = v_theme AND retenue_top3 = true AND proposition_id <> p_proposition_id;
            IF v_next_rang > 3 THEN v_next_rang := v_top3_count + 1; END IF;
        END IF;
    ELSE
        v_next_rang := NULL;
    END IF;

    INSERT INTO public.mandat2027_arbitrages_commission (
        proposition_id, thematique, voix_pour_manuel, voix_contre_manuel, voix_abstention_manuel,
        retenue_top3, rang_commission, est_competence, enjeux_servis, coherent_financier, decision,
        indicateurs_valides, commentaire, updated_at
    )
    VALUES (
        p_proposition_id, v_theme, p_voix_pour, p_voix_contre, p_voix_abstention,
        COALESCE(p_retenue_top3, false), v_next_rang, COALESCE(p_est_competence, ''), COALESCE(p_enjeux_servis, '{}'),
        COALESCE(p_coherent_financier, ''), COALESCE(p_decision, ''),
        COALESCE(p_indicateurs_valides, ''), COALESCE(p_commentaire, ''), now()
    )
    ON CONFLICT (proposition_id)
    DO UPDATE SET
        voix_pour_manuel = EXCLUDED.voix_pour_manuel,
        voix_contre_manuel = EXCLUDED.voix_contre_manuel,
        voix_abstention_manuel = EXCLUDED.voix_abstention_manuel,
        retenue_top3 = EXCLUDED.retenue_top3,
        rang_commission = EXCLUDED.rang_commission,
        est_competence = EXCLUDED.est_competence,
        enjeux_servis = EXCLUDED.enjeux_servis,
        coherent_financier = EXCLUDED.coherent_financier,
        decision = EXCLUDED.decision,
        indicateurs_valides = EXCLUDED.indicateurs_valides,
        commentaire = EXCLUDED.commentaire,
        updated_at = now();

    RETURN jsonb_build_object('proposition_id', p_proposition_id, 'retenue_top3', COALESCE(p_retenue_top3, false), 'rang_commission', v_next_rang);
END;
$$;

CREATE OR REPLACE FUNCTION public.mandat2027_commission_reorder_top3(
    p_thematique text,
    p_code text,
    p_ordered_ids uuid[]
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_theme text := trim(coalesce(p_thematique, ''));
    v_ids uuid[] := COALESCE(p_ordered_ids, '{}');
    v_pid uuid;
    v_idx integer := 0;
BEGIN
    IF public.mandat2027_resolve_phase(v_theme) <> 3 THEN
        RAISE EXCEPTION 'La séance de commission EPCI (Étape 3) n''est pas ouverte pour cette thématique.';
    END IF;
    IF NOT public.mandat2027_verify_commission_code(v_theme, p_code) THEN
        RAISE EXCEPTION 'Code d''accès de commission invalide.';
    END IF;
    IF cardinality(v_ids) > 3 THEN
        RAISE EXCEPTION 'Le Top 3 est limité à 3 actions.';
    END IF;

    FOREACH v_pid IN ARRAY v_ids LOOP
        v_idx := v_idx + 1;
        UPDATE public.mandat2027_arbitrages_commission
        SET rang_commission = v_idx, updated_at = now()
        WHERE proposition_id = v_pid AND thematique = v_theme AND retenue_top3 = true;
    END LOOP;

    RETURN jsonb_build_object('reordered', v_idx);
END;
$$;

CREATE OR REPLACE FUNCTION public.mandat2027_commission_create_or_merge_action(
    p_thematique text,
    p_code text,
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
    p_indicateurs text,
    p_voix_pour integer DEFAULT NULL,
    p_source_ids uuid[] DEFAULT '{}'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_theme text := trim(coalesce(p_thematique, ''));
    v_sources uuid[] := COALESCE(p_source_ids, '{}');
    v_sid uuid;
    v_new_id uuid;
    v_merged_count integer := 0;
    v_basket record;
BEGIN
    IF public.mandat2027_resolve_phase(v_theme) <> 3 THEN
        RAISE EXCEPTION 'La séance de commission EPCI (Étape 3) n''est pas ouverte pour cette thématique.';
    END IF;
    IF NOT public.mandat2027_verify_commission_code(v_theme, p_code) THEN
        RAISE EXCEPTION 'Code d''accès de commission invalide.';
    END IF;
    IF trim(coalesce(p_intitule, '')) = '' OR trim(coalesce(p_description, '')) = '' OR trim(coalesce(p_besoin_publics, '')) = '' THEN
        RAISE EXCEPTION 'Les champs obligatoires doivent être renseignés.';
    END IF;

    FOREACH v_sid IN ARRAY v_sources LOOP
        IF NOT EXISTS (
            SELECT 1 FROM public.mandat2027_propositions p
            WHERE p.id = v_sid AND p.thematique = v_theme AND p.statut = 'active'
        ) THEN
            RAISE EXCEPTION 'Une proposition source à fusionner est invalide pour cette commission.';
        END IF;
    END LOOP;

    INSERT INTO public.mandat2027_propositions (
        commune, thematique, elu_id, auteur_nom, intitule, description,
        besoin_publics, portee_communes, communes_concernees,
        cout_investissement, cout_fonctionnement, financements,
        acteurs_associer, acteurs_autres, echeance, indicateurs,
        statut, origine_phase
    )
    VALUES (
        'Commission EPCI', v_theme, p_elu_id, 'Commission EPCI',
        left(trim(p_intitule), 120), trim(p_description), trim(p_besoin_publics),
        COALESCE(NULLIF(p_portee_communes, ''), 'toutes_communes'), COALESCE(p_communes_concernees, '{}'),
        COALESCE(NULLIF(p_cout_investissement, ''), 'Je ne sais pas'), COALESCE(NULLIF(p_cout_fonctionnement, ''), 'Je ne sais pas'),
        trim(coalesce(p_financements, '')), COALESCE(p_acteurs_associer, '{}'), trim(coalesce(p_acteurs_autres, '')),
        COALESCE(NULLIF(p_echeance, ''), 'Milieu de mandat (2028-2029)'), trim(coalesce(p_indicateurs, '')),
        'active', 3
    )
    RETURNING id INTO v_new_id;

    FOREACH v_sid IN ARRAY v_sources LOOP
        FOR v_basket IN
            SELECT id, commune, thematique
            FROM public.mandat2027_paniers_communes
            WHERE proposition_id = v_sid
        LOOP
            IF EXISTS (
                SELECT 1 FROM public.mandat2027_paniers_communes
                WHERE commune = v_basket.commune AND thematique = v_basket.thematique AND proposition_id = v_new_id
            ) THEN
                DELETE FROM public.mandat2027_paniers_communes WHERE id = v_basket.id;
            ELSE
                UPDATE public.mandat2027_paniers_communes SET proposition_id = v_new_id WHERE id = v_basket.id;
            END IF;
        END LOOP;

        INSERT INTO public.mandat2027_votes_commission (thematique, proposition_id, elu_id, vote, updated_at)
        SELECT v_theme, v_new_id, vc.elu_id, vc.vote, vc.updated_at
        FROM public.mandat2027_votes_commission vc
        WHERE vc.proposition_id = v_sid
        ON CONFLICT (elu_id, proposition_id) DO NOTHING;

        UPDATE public.mandat2027_propositions
        SET statut = 'fusionnee', merged_into_id = v_new_id
        WHERE id = v_sid;

        v_merged_count := v_merged_count + 1;
    END LOOP;

    IF p_voix_pour IS NOT NULL THEN
        INSERT INTO public.mandat2027_arbitrages_commission (proposition_id, thematique, voix_pour_manuel, updated_at)
        VALUES (v_new_id, v_theme, p_voix_pour, now())
        ON CONFLICT (proposition_id) DO UPDATE SET voix_pour_manuel = EXCLUDED.voix_pour_manuel, updated_at = now();
    END IF;

    RETURN jsonb_build_object('id', v_new_id, 'merged_count', v_merged_count);
END;
$$;

-- 5.7 Fonctions Admin exclusives à admin@ccmvr.fr : Données de test & Réinitialisation
CREATE OR REPLACE FUNCTION public.mandat2027_admin_clear_test_data()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
    v_del_props integer := 0;
    v_del_elus integer := 0;
BEGIN
    IF v_email <> 'admin@ccmvr.fr' THEN
        RAISE EXCEPTION 'Action réservée exclusivement à admin@ccmvr.fr.';
    END IF;

    DELETE FROM public.mandat2027_arbitrages_commission
    WHERE is_test = true OR proposition_id IN (SELECT id FROM public.mandat2027_propositions WHERE is_test = true);

    DELETE FROM public.mandat2027_votes_commission
    WHERE is_test = true
       OR proposition_id IN (SELECT id FROM public.mandat2027_propositions WHERE is_test = true)
       OR elu_id IN (SELECT id FROM public.mandat2027_elus WHERE is_test = true);

    DELETE FROM public.mandat2027_paniers_communes
    WHERE is_test = true OR proposition_id IN (SELECT id FROM public.mandat2027_propositions WHERE is_test = true);

    DELETE FROM public.mandat2027_soutiens_p1
    WHERE is_test = true
       OR proposition_id IN (SELECT id FROM public.mandat2027_propositions WHERE is_test = true)
       OR elu_id IN (SELECT id FROM public.mandat2027_elus WHERE is_test = true);

    DELETE FROM public.mandat2027_votes
    WHERE is_test = true
       OR proposition_id IN (SELECT id FROM public.mandat2027_propositions WHERE is_test = true)
       OR elu_id IN (SELECT id FROM public.mandat2027_elus WHERE is_test = true);

    DELETE FROM public.mandat2027_propositions WHERE is_test = true;
    GET DIAGNOSTICS v_del_props = ROW_COUNT;

    DELETE FROM public.mandat2027_elus WHERE is_test = true;
    GET DIAGNOSTICS v_del_elus = ROW_COUNT;

    RETURN jsonb_build_object(
        'deleted_propositions', v_del_props,
        'deleted_elus', v_del_elus
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.mandat2027_admin_reset_all_data(p_confirmation text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
BEGIN
    IF v_email <> 'admin@ccmvr.fr' THEN
        RAISE EXCEPTION 'Action réservée exclusivement à admin@ccmvr.fr.';
    END IF;
    IF coalesce(p_confirmation, '') <> 'REINITIALISER' THEN
        RAISE EXCEPTION 'Confirmation invalide : tapez exactement REINITIALISER.';
    END IF;

    DELETE FROM public.mandat2027_arbitrages_commission WHERE true;
    DELETE FROM public.mandat2027_votes_commission WHERE true;
    DELETE FROM public.mandat2027_paniers_communes WHERE true;
    DELETE FROM public.mandat2027_soutiens_p1 WHERE true;
    DELETE FROM public.mandat2027_votes WHERE true;
    DELETE FROM public.mandat2027_propositions WHERE true;
    DELETE FROM public.mandat2027_elus WHERE true;

    UPDATE public.mandat2027_config
    SET mode_pilotage = 'manuel',
        phase_globale = 1,
        phase_overrides = '{}'::jsonb,
        commission_live_theme = NULL,
        commission_live_open = false,
        updated_at = now()
    WHERE id = 'global';

    RETURN jsonb_build_object('reset', true);
END;
$$;

CREATE OR REPLACE FUNCTION public.mandat2027_admin_seed_test_data()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
    v_communes text[] := ARRAY[
        'Bas-en-Basset', 'Beauzac', 'Boisset', 'La Chapelle-d''Aurec',
        'Les Villettes', 'Malvalette', 'Monistrol-sur-Loire', 'Saint-André-de-Chalencon',
        'Saint-Pal-de-Chalencon', 'Saint-Pal-de-Mons', 'Sainte-Sigolène',
        'Solignac-sous-Roche', 'Tiranges', 'Valprivas'
    ];
    -- Taille réaliste de conseil / participation par commune (Monistrol 18, Ste-Sigolène 14, Bas 12, etc.)
    v_elu_targets integer[] := ARRAY[12, 10, 3, 6, 5, 3, 18, 2, 5, 9, 14, 3, 4, 6];
    v_themes text[] := ARRAY[
        'eau_assainissement', 'environnement_energie', 'enfance_jeunesse_solidarite',
        'sport_culture', 'mobilite', 'economie', 'tourisme', 'gemapi',
        'batiment_travaux', 'dechets', 'cooperation_mutualisation', 'logement_pvd'
    ];
    v_prenoms text[] := ARRAY[
        'Claire', 'Marc', 'Sophie', 'Jean-Luc', 'Nadia', 'Philippe', 'Isabelle', 'Laurent', 'Céline',
        'Thierry', 'Valérie', 'Olivier', 'Hélène', 'Benoît', 'Sandrine', 'Christophe', 'Anne', 'Patrick',
        'Nathalie', 'Éric'
    ];
    v_noms text[] := ARRAY[
        'Martin', 'Bernard', 'Faure', 'Roux', 'Blanc', 'Girard', 'Morel', 'Fournier', 'Gauthier',
        'Vial', 'Perrin', 'Roche', 'Clément', 'Reynaud', 'Masson', 'Guérin', 'Boyer', 'Chevalier',
        'Mercier', 'Moulin'
    ];
    v_invests text[] := ARRAY['< 50 k€', '50 à 200 k€', '> 200 k€', 'Je ne sais pas'];
    v_foncts text[] := ARRAY['Aucun', '< 10 k€', '10 à 50 k€', '> 50 k€'];
    v_echs text[] := ARRAY['Début de mandat (2026-2027)', 'Milieu de mandat (2028-2029)', 'Fin de mandat (2030-2032)'];
    v_publics text[] := ARRAY['Tous les habitants', 'Familles / Enfance / Jeunesse', 'Seniors / Publics fragiles', 'Communes / Services publics', 'Entreprises / Commerces / Agriculture', 'Associations / Sport & Culture', 'Visiteurs / Touristes'];
    v_besoins text[] := ARRAY['Créer un nouvel équipement ou service', 'Rénover / moderniser / sécuriser l''existant', 'Mutualiser des moyens entre communes', 'Transition écologique / énergie / eau', 'Attractivité économique / emploi / tourisme', 'Mobilité / déplacements / accessibilité', 'Lien social / solidarité / culture / sport'];
    -- 12 thématiques × 9 idées distinctes (108 intitulés réalistes CCMVR, dont variantes proches pour tester les fusions)
    v_catalog text[] := ARRAY[
        -- 1. eau_assainissement (1..9)
        'Schéma directeur de sécurisation de l''eau potable',
        'Renouvellement prioritaire des réseaux fuyards en centre-bourg',
        'Modernisation des stations d''épuration rurales',
        'Interconnexion des réservoirs pour prévenir les sécheresses',
        'Récupération des eaux pluviales sur les bâtiments publics',
        'Aide au raccordement et contrôle de l''assainissement non collectif',
        'Télégestion et détection précoce des fuites sur le réseau',
        'Protection pérenne des captages d''eau potable',
        'Tarification incitative et sensibilisation aux économies d''eau',
        -- 2. environnement_energie (10..18)
        'Réseau de chaleur bois-énergie pour les équipements publics',
        'Ombrières photovoltaïques sur les parkings communautaires',
        'Plan de sobriété et extinction nocturne coordonnée de l''éclairage',
        'Aide à l''isolation thermique et aux pompes à chaleur des ménages',
        'Déploiement de toitures solaires en autoconsommation collective',
        'Trame verte, haies bocagères et lutte contre les îlots de chaleur',
        'Plateforme intercommunale de rénovation énergétique (guichet unique)',
        'Remplacement progressif de la flotte par des véhicules électriques',
        'Création d''une société citoyenne de production d''énergie locale',
        -- 3. enfance_jeunesse_solidarite (19..27)
        'Pôle intercommunal petite enfance et crèche multi-accueil',
        'Relais petite enfance itinérant dans les bourgs ruraux',
        'Maison des adolescents et accueil jeunes intercommunal',
        'Dispositif de lutte contre l''isolement des seniors et portage de repas',
        'Bus France Services itinérant dans les 14 communes',
        'Soutien aux accueils de loisirs sans hébergement (ALSH) pendant les vacances',
        'Bourse au permis de conduire et engagement citoyen des jeunes',
        'Maison de santé pluridisciplinaire et accueil de jeunes médecins',
        'Réseau d''aidants familiaux et séjours de répit',
        -- 4. sport_culture (28..36)
        'Pass culture et sport jeune à l''échelle des 14 communes',
        'Réseau intercommunal des médiathèques et carte unique de prêt',
        'Rénovation et mutualisation des gymnases et terrains synthétiques',
        'Soutien coordonné aux festivals et saisons culturelles locales',
        'École de musique intercommunale délocalisée dans les écoles',
        'Création d''un pôle aquatique / modernisation de la piscine',
        'Aide à l''équipement des associations sportives et culturelles',
        'Micro-folie et musée numérique itinérant dans les villages',
        'Parcours sportifs en plein air et city-stades de proximité',
        -- 5. mobilite (37..45)
        'Voie verte cyclable intercommunale et liaisons douces sécurisées',
        'Piste cyclable sécurisée entre les principaux bourgs et zones d''emploi',
        'Transport à la demande (TAD) pour les seniors et non-motorisés',
        'Aires de covoiturage aménagées aux entrées du territoire',
        'Bornes de recharge pour véhicules électriques dans chaque commune',
        'Vélos à assistance électrique en location longue durée (VAE)',
        'Navette régulière vers les gares TER et pôles scolaires',
        'Sécurisation des traversées piétonnes et cheminements écoles',
        'Plan de mobilité employeurs et vélo-écoles dans les collèges',
        -- 6. economie (46..54)
        'Pépinière d''artisans et hôtel d''entreprises mutualisé',
        'Requalification et extension des zones d''activités économiques',
        'Plateforme d''achats locaux pour la restauration collective',
        'Soutien à la transmission et reprise des commerces de proximité',
        'Fonds d''aide à l''installation des jeunes agriculteurs et circuits courts',
        'Tiers-lieu coworking et télétravail au cœur du territoire',
        'Abattoir / atelier de transformation agricole mutualisé',
        'Charte d''achat public responsable favorisant les PME locales',
        'Animation d''un club des entreprises et forum annuel de l''emploi',
        -- 7. tourisme (55..63)
        'Valorisation des Gorges de la Loire et belvédères sécurisés',
        'Signalétique unifiée VTT, trail et randonnée pédestre',
        'Office de tourisme connecté et bornes d''information 24/7',
        'Circuit patrimonial des chapelles, châteaux et bourgs de caractère',
        'Aires d''accueil camping-cars éco-responsables et haltes fluviales',
        'Promotion de l''itinérance douce et hébergements insolites',
        'Label « Terroir & Savoir-faire CCMVR » pour les producteurs',
        'Aménagement de sites de baignade et bases nautiques estivales',
        'Calendrier numérique unique des manifestations touristiques',
        -- 8. gemapi (64..72)
        'Restauration des zones humides et zones d''expansion des crues',
        'Entretien coordonné des berges de la Loire et de ses affluents',
        'Programme de prévention des inondations sur les points noirs',
        'Lutte contre les espèces invasives (renouée du Japon, ambroisie)',
        'Désimperméabilisation des cours d''école et parkings communaux',
        'Surveillance hydrologique et alerte crue en temps réel',
        'Réhabilitation des seuils et continuité écologique des rivières',
        'Sensibilisation des riverains à la gestion des eaux pluviales',
        'Plan d''action contre les ruissellements agricoles et routiers',
        -- 9. batiment_travaux (73..81)
        'Programme pluriannuel de rénovation thermique des bâtiments publics',
        'Mise en accessibilité PMR des mairies et équipements communautaires',
        'Centralisation et suivi énergétique en temps réel du patrimoine bâti',
        'Mutualisation d''une équipe technique pour les gros travaux communaux',
        'Désamiantage et réfection des toitures des bâtiments anciens',
        'Construction d''un centre technique intercommunal partagé',
        'Végétalisation des abords et îlots de fraîcheur des équipements',
        'Audit sécurité incendie et mise aux normes des salles polyvalentes',
        'Recours aux matériaux biosourcés locaux dans les marchés publics',
        -- 10. dechets (82..90)
        'Déploiement du compostage collectif et broyage des déchets verts',
        'Modernisation des déchèteries et création d''une ressourcerie',
        'Généralisation de la tarification incitative (TEOMI)',
        'Lutte contre les dépôts sauvages par vidéoverbalisation mobile',
        'Extension des points d''apport volontaire et tri des biodéchets',
        'Réduction des déchets dans les écoles et manifestations locales',
        'Collecte spécifique pour les professionnels et artisans',
        'Broyage à domicile et réemploi des matériaux du BTP',
        'Campagne territoire zéro gaspillage alimentaire en cantine',
        -- 11. cooperation_mutualisation (91..99)
        'Groupement de commandes et achats mutualisés entre les 14 mairies',
        'Brigade technique et parc de matériel partagé (nacelle, balayeuse)',
        'Service commun d''instruction des autorisations d''urbanisme (ADS)',
        'Mutualisation de la cybersécurité, RGPD et logiciels métiers',
        'Secrétariat de mairie itinérant et renfort administratif partagé',
        'Pôle commun d''ingénierie pour monter les dossiers de subventions',
        'Partage de salles, véhicules et minibus entre communes voisines',
        'Formation conjointe des élus et des agents communaux',
        'Schéma de mutualisation des polices municipales / gardes champêtres',
        -- 12. logement_pvd (100..108)
        'Opération programmée d''amélioration de l''habitat (OPAH) en centre-bourg',
        'Aide à la remise sur le marché des logements vacants',
        'Création de logements locatifs sociaux et intermédiaires adaptés',
        'Résidence seniors et habitat inclusif proche des commerces',
        'Fonds de soutien à la rénovation des façades en cœur de village',
        'Hébergement temporaire pour jeunes travailleurs et saisonniers',
        'Lutte contre la précarité énergétique et l''habitat indigne',
        'Reconversion de friches urbaines en logements durables',
        'Accompagnement des propriétaires bailleurs pour le conventionnement'
    ];
    c_idx integer;
    e_idx integer;
    t_idx integer;
    p_idx integer;
    v_commune text;
    v_theme text;
    v_elu_target integer;
    v_elu_id uuid;
    v_elu_ids uuid[];
    v_num_props integer;
    v_intitule text;
    v_voix integer;
    v_elu_count integer := 0;
    v_prop_count integer := 0;
    v_basket_count integer := 0;
    v_arb_count integer := 0;
    v_pick record;
    v_rang integer;
    v_top3 integer;
BEGIN
    IF v_email <> 'admin@ccmvr.fr' THEN
        RAISE EXCEPTION 'Action réservée exclusivement à admin@ccmvr.fr.';
    END IF;

    PERFORM public.mandat2027_admin_clear_test_data();

    FOR c_idx IN 1..array_length(v_communes, 1) LOOP
        v_commune := v_communes[c_idx];
        v_elu_target := v_elu_targets[c_idx];
        v_elu_ids := '{}';

        -- Création des élus réalistes selon la taille de la commune
        FOR e_idx IN 1..v_elu_target LOOP
            INSERT INTO public.mandat2027_elus (commune, prenom, nom, nom_normalise, is_test)
            VALUES (
                v_commune,
                v_prenoms[((c_idx + e_idx * 3) % array_length(v_prenoms, 1)) + 1],
                v_noms[((c_idx * 2 + e_idx) % array_length(v_noms, 1)) + 1],
                lower(v_prenoms[((c_idx + e_idx * 3) % array_length(v_prenoms, 1)) + 1] || ' ' || v_noms[((c_idx * 2 + e_idx) % array_length(v_noms, 1)) + 1]) || ' test ' || e_idx,
                true
            )
            ON CONFLICT ON CONSTRAINT mandat2027_elus_commune_nom_unique
            DO UPDATE SET last_seen_at = now(), is_test = true
            RETURNING id INTO v_elu_id;

            v_elu_ids := array_append(v_elu_ids, v_elu_id);
            v_elu_count := v_elu_count + 1;
        END LOOP;

        -- Répartition contrastée : grosses communes avec 6 à 9 idées sur plusieurs thèmes, petites communes plus pauvres (0 à 3)
        FOR t_idx IN 1..12 LOOP
            v_theme := v_themes[t_idx];

            IF v_elu_target >= 12 THEN
                -- Monistrol (18), Ste-Sigolène (14), Bas-en-Basset (12) : 6 à 9 idées sur la majorité des thèmes
                IF ((c_idx + t_idx) % 4) = 0 THEN
                    v_num_props := 3 + ((c_idx + t_idx) % 2);
                ELSE
                    v_num_props := 6 + ((c_idx * 3 + t_idx) % 4); -- 6, 7, 8 ou 9 idées
                END IF;
            ELSIF v_elu_target >= 9 THEN
                -- Beauzac (10), St-Pal-de-Mons (9) : 5 à 7 idées sur les thèmes phares, 2-3 ailleurs
                IF ((c_idx + t_idx) % 3) = 0 THEN
                    v_num_props := 2 + ((c_idx + t_idx) % 2);
                ELSE
                    v_num_props := 5 + ((c_idx + t_idx) % 3); -- 5, 6 ou 7 idées
                END IF;
            ELSIF v_elu_target >= 5 THEN
                -- Communes moyennes (5-6 élus) : 3 à 5 idées sur moitié des thèmes, 0 à 2 sur le reste
                IF ((c_idx + t_idx) % 2) = 0 THEN
                    v_num_props := 3 + ((c_idx + t_idx) % 3); -- 3, 4 ou 5 idées
                ELSE
                    v_num_props := (c_idx + t_idx) % 3; -- 0, 1 ou 2 idées
                END IF;
            ELSE
                -- Petites communes rurales (2-4 élus) : plus pauvres (0 à 2 idées, parfois 3)
                IF ((c_idx + t_idx) % 5) = 0 THEN
                    v_num_props := 3;
                ELSIF ((c_idx + t_idx) % 3) = 0 THEN
                    v_num_props := 0;
                ELSE
                    v_num_props := 1 + ((c_idx + t_idx) % 2); -- 1 ou 2 idées
                END IF;
            END IF;

            IF v_num_props > 9 THEN
                v_num_props := 9;
            END IF;

            FOR p_idx IN 1..v_num_props LOOP
                v_elu_id := v_elu_ids[((p_idx - 1) % array_length(v_elu_ids, 1)) + 1];
                v_intitule := v_catalog[((t_idx - 1) * 9) + p_idx] || ' (' || v_commune || ')';
                v_voix := CASE
                    WHEN v_commune = 'Monistrol-sur-Loire' AND v_theme = 'economie' THEN 0
                    ELSE GREATEST(1, LEAST(v_elu_target, ROUND(v_elu_target * (0.85 - (p_idx - 1) * 0.08))::integer + ((c_idx + p_idx) % 3)))
                END;

                INSERT INTO public.mandat2027_propositions (
                    commune, thematique, elu_id, auteur_nom, intitule, description, besoin_publics,
                    portee_communes, communes_concernees, cout_investissement, cout_fonctionnement,
                    financements, acteurs_associer, echeance, indicateurs, statut, origine_phase,
                    voix_commune_assemblee, is_test
                ) VALUES (
                    v_commune, v_theme, v_elu_id,
                    v_prenoms[((c_idx + p_idx * 3) % array_length(v_prenoms, 1)) + 1] || ' ' || v_noms[((c_idx * 2 + p_idx) % array_length(v_noms, 1)) + 1],
                    left(v_intitule, 118),
                    'Proposition détaillée portée par un élu de ' || v_commune || ' dans le cadre de la consultation 2026-2032 : mise en œuvre opérationnelle sur le terrain et évaluation annuelle.',
                    'Public : ' || v_publics[((t_idx + p_idx) % 7) + 1] || ' | Besoin : ' || v_besoins[((t_idx + c_idx + p_idx) % 7) + 1],
                    CASE WHEN (p_idx % 3) = 0 THEN 'toutes_communes' WHEN (p_idx % 2) = 0 THEN 'plusieurs_communes' ELSE 'notre_commune' END,
                    CASE WHEN (p_idx % 2) = 0 THEN ARRAY[v_commune, v_communes[(c_idx % 14) + 1]] ELSE ARRAY[v_commune] END,
                    v_invests[((c_idx + t_idx + p_idx) % 4) + 1],
                    v_foncts[((c_idx + p_idx) % 4) + 1],
                    CASE WHEN (p_idx % 2) = 0 THEN 'DETR (État), Région AuRA, Département 43' ELSE 'Fonds Vert, Agence de l''Eau, Autofinancement' END,
                    ARRAY['Communes', 'Habitants'],
                    v_echs[((c_idx + p_idx) % 3) + 1],
                    'Nombre de bénéficiaires et bilan annuel en commission',
                    'active', 1, v_voix, true
                );
                v_prop_count := v_prop_count + 1;
            END LOOP;
        END LOOP;
    END LOOP;

    -- Étape 2 : Paniers communaux (Top 3) pour 11 communes, en laissant Monistrol-sur-Loire / Économie vierge pour démonstration
    FOR c_idx IN 1..11 LOOP
        v_commune := v_communes[c_idx];
        FOR t_idx IN 1..12 LOOP
            v_theme := v_themes[t_idx];
            IF v_commune = 'Monistrol-sur-Loire' AND v_theme = 'economie' THEN
                CONTINUE;
            END IF;
            v_rang := 0;
            FOR v_pick IN
                SELECT id FROM public.mandat2027_propositions
                WHERE commune = v_commune AND thematique = v_theme AND statut = 'active' AND is_test = true
                ORDER BY COALESCE(voix_commune_assemblee, 0) DESC, created_at ASC
                LIMIT 3
            LOOP
                v_rang := v_rang + 1;
                INSERT INTO public.mandat2027_paniers_communes (commune, thematique, proposition_id, rang, valide_par, is_test)
                VALUES (v_commune, v_theme, v_pick.id, v_rang, 'Conseil municipal ' || v_commune || ' (Test)', true)
                ON CONFLICT DO NOTHING;
                v_basket_count := v_basket_count + 1;
            END LOOP;
        END LOOP;
    END LOOP;

    -- Étape 3 : Arbitrages Commission EPCI sur les 5 premières thématiques (Économie laissée vierge de votes en Étape 3)
    FOR t_idx IN 1..5 LOOP
        v_theme := v_themes[t_idx];
        v_top3 := 0;
        FOR v_pick IN
            SELECT p.id
            FROM public.mandat2027_propositions p
            WHERE p.thematique = v_theme AND p.statut = 'active' AND p.is_test = true
              AND EXISTS (SELECT 1 FROM public.mandat2027_paniers_communes b WHERE b.proposition_id = p.id)
            ORDER BY COALESCE(p.voix_commune_assemblee, 0) DESC, p.created_at ASC
            LIMIT 4
        LOOP
            v_top3 := v_top3 + 1;
            INSERT INTO public.mandat2027_arbitrages_commission (
                proposition_id, thematique, voix_pour_manuel, voix_contre_manuel, voix_abstention_manuel,
                retenue_top3, rang_commission, est_competence, enjeux_servis, coherent_financier, decision,
                indicateurs_valides, commentaire, is_test
            ) VALUES (
                v_pick.id, v_theme,
                16 - v_top3, 1 + (v_top3 % 2), 2,
                (v_top3 <= 3),
                CASE WHEN v_top3 <= 3 THEN v_top3 ELSE NULL END,
                'Oui',
                ARRAY['Ambition', 'Exigence'],
                CASE WHEN v_top3 <= 2 THEN 'Oui' ELSE 'À redimensionner' END,
                CASE WHEN v_top3 <= 3 THEN 'Retenue' ELSE 'À reformuler' END,
                'Suivi semestriel en commission',
                'Arbitrage simulé (données de test)',
                true
            )
            ON CONFLICT (proposition_id) DO NOTHING;
            v_arb_count := v_arb_count + 1;
        END LOOP;
    END LOOP;

    RETURN jsonb_build_object(
        'elus_created', v_elu_count,
        'propositions_created', v_prop_count,
        'paniers_created', v_basket_count,
        'arbitrages_created', v_arb_count
    );
END;
$$;

-- Permissions d'exécution v3
GRANT EXECUTE ON FUNCTION public.mandat2027_get_commune_phase2_catalog(text, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mandat2027_commune_set_votes(text, text, text, uuid, integer) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mandat2027_commune_create_or_merge_action(text, text, text, uuid, text, text, text, text, text[], text, text, text, text[], text, text, text, integer, uuid[]) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mandat2027_verify_commission_code(text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mandat2027_get_commission_session(text, uuid, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mandat2027_cast_commission_vote(uuid, uuid, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mandat2027_commission_save_arbitrage(text, text, uuid, integer, integer, integer, boolean, text, text[], text, text, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mandat2027_commission_reorder_top3(text, text, uuid[]) TO anon, authenticated;

-- 5.8 Confidentialité Étape 1 : masquer la liste publique des élus & permettre édition/suppression de ses propres idées
REVOKE EXECUTE ON FUNCTION public.mandat2027_get_elus_commune(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mandat2027_get_elus_commune(text) TO authenticated;

CREATE OR REPLACE FUNCTION public.mandat2027_update_my_proposition(
    p_commune text,
    p_thematique text,
    p_elu_id uuid,
    p_proposition_id uuid,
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
    v_phase integer;
BEGIN
    v_phase := public.mandat2027_resolve_phase(trim(p_thematique));
    IF v_phase <> 1 THEN
        RAISE EXCEPTION 'La modification n''est possible que pendant l''Étape 1 (Boîte à idées).';
    END IF;

    IF trim(coalesce(p_intitule, '')) = '' OR trim(coalesce(p_description, '')) = '' OR trim(coalesce(p_besoin_publics, '')) = '' THEN
        RAISE EXCEPTION 'Les champs obligatoires doivent être renseignés.';
    END IF;

    UPDATE public.mandat2027_propositions
    SET intitule = left(trim(p_intitule), 120),
        description = trim(p_description),
        besoin_publics = trim(p_besoin_publics),
        portee_communes = p_portee_communes,
        communes_concernees = COALESCE(p_communes_concernees, '{}'),
        cout_investissement = p_cout_investissement,
        cout_fonctionnement = p_cout_fonctionnement,
        financements = trim(coalesce(p_financements, '')),
        acteurs_associer = COALESCE(p_acteurs_associer, '{}'),
        acteurs_autres = trim(coalesce(p_acteurs_autres, '')),
        echeance = p_echeance,
        indicateurs = trim(coalesce(p_indicateurs, ''))
    WHERE id = p_proposition_id
      AND elu_id = p_elu_id
      AND commune = trim(p_commune)
      AND thematique = trim(p_thematique)
      AND statut = 'active';

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Proposition introuvable ou vous n''êtes pas autorisé à la modifier.';
    END IF;

    UPDATE public.mandat2027_elus SET last_seen_at = now() WHERE id = p_elu_id;

    RETURN jsonb_build_object('updated', true, 'id', p_proposition_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.mandat2027_delete_my_proposition(
    p_commune text,
    p_thematique text,
    p_elu_id uuid,
    p_proposition_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_phase integer;
BEGIN
    v_phase := public.mandat2027_resolve_phase(trim(p_thematique));
    IF v_phase <> 1 THEN
        RAISE EXCEPTION 'La suppression n''est possible que pendant l''Étape 1 (Boîte à idées).';
    END IF;

    DELETE FROM public.mandat2027_propositions
    WHERE id = p_proposition_id
      AND elu_id = p_elu_id
      AND commune = trim(p_commune)
      AND thematique = trim(p_thematique)
      AND statut = 'active';

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Proposition introuvable ou vous n''êtes pas autorisé à la supprimer.';
    END IF;

    UPDATE public.mandat2027_elus SET last_seen_at = now() WHERE id = p_elu_id;

    RETURN jsonb_build_object('deleted', true, 'id', p_proposition_id);
END;
$$;

GRANT EXECUTE ON FUNCTION public.mandat2027_update_my_proposition(text, text, uuid, uuid, text, text, text, text, text[], text, text, text, text[], text, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mandat2027_delete_my_proposition(text, text, uuid, uuid) TO anon, authenticated;

-- 5.9 Phase 4 : Arbitrage Techniciens (clôture des votes commission)
ALTER TABLE public.mandat2027_config DROP CONSTRAINT IF EXISTS mandat2027_config_phase_globale_check;
ALTER TABLE public.mandat2027_config ADD CONSTRAINT mandat2027_config_phase_globale_check CHECK (phase_globale BETWEEN 1 AND 4);
ALTER TABLE public.mandat2027_config ADD COLUMN IF NOT EXISTS date_debut_phase4 timestamptz;

CREATE OR REPLACE FUNCTION public.mandat2027_resolve_phase(p_thematique text)
RETURNS integer
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_cfg public.mandat2027_config%ROWTYPE;
    v_override text;
    v_phase integer;
BEGIN
    SELECT * INTO v_cfg FROM public.mandat2027_config WHERE id = 'global';
    IF NOT FOUND THEN
        RETURN 1;
    END IF;

    IF p_thematique IS NOT NULL AND v_cfg.phase_overrides ? p_thematique THEN
        v_override := v_cfg.phase_overrides ->> p_thematique;
        IF v_override IN ('1', '2', '3', '4') THEN
            RETURN v_override::integer;
        END IF;
    END IF;

    IF v_cfg.mode_pilotage = 'dates' THEN
        v_phase := 1;
        IF v_cfg.date_debut_phase2 IS NOT NULL AND now() >= v_cfg.date_debut_phase2 THEN
            v_phase := 2;
        END IF;
        IF v_cfg.date_debut_phase3 IS NOT NULL AND now() >= v_cfg.date_debut_phase3 THEN
            v_phase := 3;
        END IF;
        IF v_cfg.date_debut_phase4 IS NOT NULL AND now() >= v_cfg.date_debut_phase4 THEN
            v_phase := 4;
        END IF;
        RETURN v_phase;
    END IF;

    RETURN COALESCE(v_cfg.phase_globale, 1);
END;
$$;

CREATE OR REPLACE FUNCTION public.mandat2027_get_phases_state()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_cfg public.mandat2027_config%ROWTYPE;
    v_themes text[] := ARRAY[
        'eau_assainissement', 'environnement_energie', 'enfance_jeunesse_solidarite',
        'sport_culture', 'mobilite', 'economie', 'tourisme', 'gemapi',
        'batiment_travaux', 'dechets', 'cooperation_mutualisation', 'logement_pvd'
    ];
    v_th text;
    v_eff jsonb := '{}'::jsonb;
BEGIN
    SELECT * INTO v_cfg FROM public.mandat2027_config WHERE id = 'global';
    FOREACH v_th IN ARRAY v_themes LOOP
        v_eff := v_eff || jsonb_build_object(v_th, public.mandat2027_resolve_phase(v_th));
    END LOOP;

    RETURN jsonb_build_object(
        'mode_pilotage', COALESCE(v_cfg.mode_pilotage, 'manuel'),
        'phase_globale', COALESCE(v_cfg.phase_globale, 1),
        'date_debut_phase2', v_cfg.date_debut_phase2,
        'date_debut_phase3', v_cfg.date_debut_phase3,
        'date_debut_phase4', v_cfg.date_debut_phase4,
        'phase_overrides', COALESCE(v_cfg.phase_overrides, '{}'::jsonb),
        'commission_live_theme', v_cfg.commission_live_theme,
        'commission_live_open', COALESCE(v_cfg.commission_live_open, false),
        'effective_phases', v_eff
    );
END;
$$;
GRANT EXECUTE ON FUNCTION public.mandat2027_commission_create_or_merge_action(text, text, uuid, text, text, text, text, text[], text, text, text, text[], text, text, text, integer, uuid[]) TO anon, authenticated;

REVOKE ALL ON FUNCTION public.mandat2027_admin_clear_test_data() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.mandat2027_admin_clear_test_data() TO authenticated;
REVOKE ALL ON FUNCTION public.mandat2027_admin_reset_all_data(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.mandat2027_admin_reset_all_data(text) TO authenticated;
REVOKE ALL ON FUNCTION public.mandat2027_admin_seed_test_data() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.mandat2027_admin_seed_test_data() TO authenticated;

-- ============================================================================
-- 5.10 Durcissement sécurité, rotation codes & optimisations SQL (v3.6)
-- ============================================================================

-- 1. Révocation de l'ancienne RPC P1 inutilisée
REVOKE EXECUTE ON FUNCTION public.mandat2027_toggle_soutien_p1(uuid, uuid) FROM PUBLIC, anon, authenticated;

-- 2. Index sur les clés étrangères non indexées
CREATE INDEX IF NOT EXISTS idx_mandat2027_paniers_prop ON public.mandat2027_paniers_communes (proposition_id);
CREATE INDEX IF NOT EXISTS idx_mandat2027_prop_merged_into ON public.mandat2027_propositions (merged_into_id) WHERE merged_into_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_mandat2027_votes_prop ON public.mandat2027_votes (proposition_id);

-- 3. Optimisation des policies RLS admin ((select auth.jwt()))
DO $$
DECLARE
    tbl text;
    pol text;
    tables text[] := ARRAY[
        'mandat2027_elus',
        'mandat2027_propositions',
        'mandat2027_votes',
        'mandat2027_config',
        'mandat2027_commune_codes',
        'mandat2027_commission_codes',
        'mandat2027_soutiens_p1',
        'mandat2027_paniers_communes',
        'mandat2027_votes_commission',
        'mandat2027_arbitrages_commission'
    ];
BEGIN
    FOREACH tbl IN ARRAY tables LOOP
        pol := 'mandat2027_admin_all_' || replace(tbl, 'mandat2027_', '');
        EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', pol, tbl);
        EXECUTE format(
            'CREATE POLICY %I ON public.%I FOR ALL TO authenticated ' ||
            'USING (lower(coalesce((select auth.jwt()) ->> ''email'', '''')) IN (''admin2@ccmvr.fr'', ''admin@ccmvr.fr'')) ' ||
            'WITH CHECK (lower(coalesce((select auth.jwt()) ->> ''email'', '''')) IN (''admin2@ccmvr.fr'', ''admin@ccmvr.fr''))',
            pol, tbl
        );
    END LOOP;
END
$$;

-- 4. Réordonnancement automatique des rangs de panier après fusion
CREATE OR REPLACE FUNCTION public.mandat2027_resequence_basket(
    p_commune text,
    p_thematique text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_row record;
    v_idx integer := 0;
BEGIN
    FOR v_row IN
        SELECT id, rang
        FROM public.mandat2027_paniers_communes
        WHERE commune = p_commune AND thematique = p_thematique
        ORDER BY rang ASC
    LOOP
        v_idx := v_idx + 1;
        IF v_row.rang <> v_idx THEN
            UPDATE public.mandat2027_paniers_communes
            SET rang = v_idx
            WHERE id = v_row.id;
        END IF;
    END LOOP;
END;
$$;
REVOKE ALL ON FUNCTION public.mandat2027_resequence_basket(text, text) FROM PUBLIC, anon, authenticated;

-- Mise à jour des 3 fonctions de fusion pour réordonner les rangs après suppression d'un doublon
CREATE OR REPLACE FUNCTION public.mandat2027_admin_merge_propositions(
    p_target_id uuid,
    p_source_ids uuid[]
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_email text := lower(coalesce((select auth.jwt()) ->> 'email', ''));
    v_target public.mandat2027_propositions%ROWTYPE;
    v_src public.mandat2027_propositions%ROWTYPE;
    v_sid uuid;
    v_merged_count integer := 0;
    v_basket record;
BEGIN
    IF v_email NOT IN ('admin2@ccmvr.fr', 'admin@ccmvr.fr') THEN
        RAISE EXCEPTION 'Accès administrateur requis.';
    END IF;

    SELECT * INTO v_target FROM public.mandat2027_propositions WHERE id = p_target_id AND statut = 'active';
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Proposition cible introuvable ou non active.';
    END IF;

    FOREACH v_sid IN ARRAY COALESCE(p_source_ids, '{}') LOOP
        IF v_sid = p_target_id THEN
            CONTINUE;
        END IF;

        SELECT * INTO v_src FROM public.mandat2027_propositions WHERE id = v_sid AND statut = 'active';
        IF NOT FOUND THEN
            CONTINUE;
        END IF;

        IF v_src.thematique <> v_target.thematique THEN
            RAISE EXCEPTION 'Impossible de fusionner des propositions de thématiques différentes.';
        END IF;

        INSERT INTO public.mandat2027_soutiens_p1 (thematique, elu_id, proposition_id, created_at)
        SELECT v_target.thematique, s.elu_id, p_target_id, s.created_at
        FROM public.mandat2027_soutiens_p1 s
        WHERE s.proposition_id = v_sid
        ON CONFLICT (elu_id, proposition_id) DO NOTHING;

        FOR v_basket IN
            SELECT id, commune, thematique
            FROM public.mandat2027_paniers_communes
            WHERE proposition_id = v_sid
        LOOP
            IF EXISTS (
                SELECT 1 FROM public.mandat2027_paniers_communes
                WHERE commune = v_basket.commune AND thematique = v_basket.thematique AND proposition_id = p_target_id
            ) THEN
                DELETE FROM public.mandat2027_paniers_communes WHERE id = v_basket.id;
                PERFORM public.mandat2027_resequence_basket(v_basket.commune, v_basket.thematique);
            ELSE
                UPDATE public.mandat2027_paniers_communes SET proposition_id = p_target_id WHERE id = v_basket.id;
            END IF;
        END LOOP;

        INSERT INTO public.mandat2027_votes_commission (thematique, proposition_id, elu_id, vote, updated_at)
        SELECT v_target.thematique, p_target_id, vc.elu_id, vc.vote, vc.updated_at
        FROM public.mandat2027_votes_commission vc
        WHERE vc.proposition_id = v_sid
        ON CONFLICT (elu_id, proposition_id) DO NOTHING;

        UPDATE public.mandat2027_propositions
        SET statut = 'fusionnee', merged_into_id = p_target_id
        WHERE id = v_sid;

        v_merged_count := v_merged_count + 1;
    END LOOP;

    RETURN jsonb_build_object('merged_count', v_merged_count, 'target_id', p_target_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.mandat2027_commune_create_or_merge_action(
    p_commune text,
    p_thematique text,
    p_code text,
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
    p_indicateurs text,
    p_voix_assemblee integer DEFAULT NULL,
    p_source_ids uuid[] DEFAULT '{}'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_commune text := trim(coalesce(p_commune, ''));
    v_theme text := trim(coalesce(p_thematique, ''));
    v_sources uuid[] := COALESCE(p_source_ids, '{}');
    v_sid uuid;
    v_new_id uuid;
    v_merged_count integer := 0;
    v_basket record;
BEGIN
    IF public.mandat2027_resolve_phase(v_theme) <> 2 THEN
        RAISE EXCEPTION 'La consolidation communale (Étape 2) n''est pas ouverte pour cette thématique.';
    END IF;
    IF NOT public.mandat2027_verify_commune_code(v_commune, p_code) THEN
        RAISE EXCEPTION 'Code d''accès communal invalide.';
    END IF;
    IF trim(coalesce(p_intitule, '')) = '' OR trim(coalesce(p_description, '')) = '' OR trim(coalesce(p_besoin_publics, '')) = '' THEN
        RAISE EXCEPTION 'Les champs obligatoires doivent être renseignés.';
    END IF;

    FOREACH v_sid IN ARRAY v_sources LOOP
        IF NOT EXISTS (
            SELECT 1 FROM public.mandat2027_propositions p
            WHERE p.id = v_sid AND p.commune = v_commune AND p.thematique = v_theme AND p.statut = 'active'
        ) THEN
            RAISE EXCEPTION 'Une proposition source à fusionner est invalide pour cette commune.';
        END IF;
    END LOOP;

    INSERT INTO public.mandat2027_propositions (
        commune, thematique, elu_id, auteur_nom, intitule, description,
        besoin_publics, portee_communes, communes_concernees,
        cout_investissement, cout_fonctionnement, financements,
        acteurs_associer, acteurs_autres, echeance, indicateurs,
        statut, origine_phase, voix_commune_assemblee
    )
    VALUES (
        v_commune, v_theme, p_elu_id, 'Conseil municipal (' || v_commune || ')',
        left(trim(p_intitule), 120), trim(p_description), trim(p_besoin_publics),
        COALESCE(NULLIF(p_portee_communes, ''), 'notre_commune'), COALESCE(p_communes_concernees, ARRAY[v_commune]),
        COALESCE(NULLIF(p_cout_investissement, ''), 'Je ne sais pas'), COALESCE(NULLIF(p_cout_fonctionnement, ''), 'Je ne sais pas'),
        trim(coalesce(p_financements, '')), COALESCE(p_acteurs_associer, '{}'), trim(coalesce(p_acteurs_autres, '')),
        COALESCE(NULLIF(p_echeance, ''), 'Milieu de mandat (2028-2029)'), trim(coalesce(p_indicateurs, '')),
        'active', 2, p_voix_assemblee
    )
    RETURNING id INTO v_new_id;

    FOREACH v_sid IN ARRAY v_sources LOOP
        FOR v_basket IN
            SELECT id, commune, thematique
            FROM public.mandat2027_paniers_communes
            WHERE proposition_id = v_sid AND commune = v_commune AND thematique = v_theme
        LOOP
            IF EXISTS (
                SELECT 1 FROM public.mandat2027_paniers_communes
                WHERE commune = v_basket.commune AND thematique = v_basket.thematique AND proposition_id = v_new_id
            ) THEN
                DELETE FROM public.mandat2027_paniers_communes WHERE id = v_basket.id;
                PERFORM public.mandat2027_resequence_basket(v_basket.commune, v_basket.thematique);
            ELSE
                UPDATE public.mandat2027_paniers_communes SET proposition_id = v_new_id WHERE id = v_basket.id;
            END IF;
        END LOOP;

        UPDATE public.mandat2027_propositions
        SET statut = 'fusionnee', merged_into_id = v_new_id
        WHERE id = v_sid;

        v_merged_count := v_merged_count + 1;
    END LOOP;

    RETURN jsonb_build_object('id', v_new_id, 'merged_count', v_merged_count);
END;
$$;

CREATE OR REPLACE FUNCTION public.mandat2027_commission_create_or_merge_action(
    p_thematique text,
    p_code text,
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
    p_indicateurs text,
    p_voix_pour integer DEFAULT NULL,
    p_source_ids uuid[] DEFAULT '{}'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_theme text := trim(coalesce(p_thematique, ''));
    v_sources uuid[] := COALESCE(p_source_ids, '{}');
    v_sid uuid;
    v_new_id uuid;
    v_merged_count integer := 0;
    v_basket record;
BEGIN
    IF public.mandat2027_resolve_phase(v_theme) <> 3 THEN
        RAISE EXCEPTION 'La séance de commission EPCI (Étape 3) n''est pas ouverte pour cette thématique.';
    END IF;
    IF NOT public.mandat2027_verify_commission_code(v_theme, p_code) THEN
        RAISE EXCEPTION 'Code d''accès de commission invalide.';
    END IF;
    IF trim(coalesce(p_intitule, '')) = '' OR trim(coalesce(p_description, '')) = '' OR trim(coalesce(p_besoin_publics, '')) = '' THEN
        RAISE EXCEPTION 'Les champs obligatoires doivent être renseignés.';
    END IF;

    FOREACH v_sid IN ARRAY v_sources LOOP
        IF NOT EXISTS (
            SELECT 1 FROM public.mandat2027_propositions p
            WHERE p.id = v_sid AND p.thematique = v_theme AND p.statut = 'active'
        ) THEN
            RAISE EXCEPTION 'Une proposition source à fusionner est invalide pour cette commission.';
        END IF;
    END LOOP;

    INSERT INTO public.mandat2027_propositions (
        commune, thematique, elu_id, auteur_nom, intitule, description,
        besoin_publics, portee_communes, communes_concernees,
        cout_investissement, cout_fonctionnement, financements,
        acteurs_associer, acteurs_autres, echeance, indicateurs,
        statut, origine_phase
    )
    VALUES (
        'Commission EPCI', v_theme, p_elu_id, 'Commission EPCI',
        left(trim(p_intitule), 120), trim(p_description), trim(p_besoin_publics),
        COALESCE(NULLIF(p_portee_communes, ''), 'toutes_communes'), COALESCE(p_communes_concernees, '{}'),
        COALESCE(NULLIF(p_cout_investissement, ''), 'Je ne sais pas'), COALESCE(NULLIF(p_cout_fonctionnement, ''), 'Je ne sais pas'),
        trim(coalesce(p_financements, '')), COALESCE(p_acteurs_associer, '{}'), trim(coalesce(p_acteurs_autres, '')),
        COALESCE(NULLIF(p_echeance, ''), 'Milieu de mandat (2028-2029)'), trim(coalesce(p_indicateurs, '')),
        'active', 3
    )
    RETURNING id INTO v_new_id;

    FOREACH v_sid IN ARRAY v_sources LOOP
        FOR v_basket IN
            SELECT id, commune, thematique
            FROM public.mandat2027_paniers_communes
            WHERE proposition_id = v_sid
        LOOP
            IF EXISTS (
                SELECT 1 FROM public.mandat2027_paniers_communes
                WHERE commune = v_basket.commune AND thematique = v_basket.thematique AND proposition_id = v_new_id
            ) THEN
                DELETE FROM public.mandat2027_paniers_communes WHERE id = v_basket.id;
                PERFORM public.mandat2027_resequence_basket(v_basket.commune, v_basket.thematique);
            ELSE
                UPDATE public.mandat2027_paniers_communes SET proposition_id = v_new_id WHERE id = v_basket.id;
            END IF;
        END LOOP;

        INSERT INTO public.mandat2027_votes_commission (thematique, proposition_id, elu_id, vote, updated_at)
        SELECT v_theme, v_new_id, vc.elu_id, vc.vote, vc.updated_at
        FROM public.mandat2027_votes_commission vc
        WHERE vc.proposition_id = v_sid
        ON CONFLICT (elu_id, proposition_id) DO NOTHING;

        UPDATE public.mandat2027_propositions
        SET statut = 'fusionnee', merged_into_id = v_new_id
        WHERE id = v_sid;

        v_merged_count := v_merged_count + 1;
    END LOOP;

    IF p_voix_pour IS NOT NULL THEN
        INSERT INTO public.mandat2027_arbitrages_commission (proposition_id, thematique, voix_pour_manuel, updated_at)
        VALUES (v_new_id, v_theme, p_voix_pour, now())
        ON CONFLICT (proposition_id) DO UPDATE SET voix_pour_manuel = EXCLUDED.voix_pour_manuel, updated_at = now();
    END IF;

    RETURN jsonb_build_object('id', v_new_id, 'merged_count', v_merged_count);
END;
$$;

-- 5. Rotation aléatoire de tous les codes d'accès (Admin uniquement)
CREATE OR REPLACE FUNCTION public.mandat2027_admin_rotate_all_codes()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_email text := lower(coalesce((select auth.jwt()) ->> 'email', ''));
    v_commune_count integer := 0;
    v_commission_count integer := 0;
BEGIN
    IF v_email NOT IN ('admin2@ccmvr.fr', 'admin@ccmvr.fr') THEN
        RAISE EXCEPTION 'Accès administrateur requis.';
    END IF;

    UPDATE public.mandat2027_commune_codes
    SET code_acces = 'COM-' || upper(substr(encode(gen_random_bytes(4), 'hex'), 1, 6)),
        updated_at = now()
    WHERE true;
    GET DIAGNOSTICS v_commune_count = ROW_COUNT;

    UPDATE public.mandat2027_commission_codes
    SET code_acces = 'EPCI-' || upper(substr(encode(gen_random_bytes(4), 'hex'), 1, 6)),
        updated_at = now()
    WHERE true;
    GET DIAGNOSTICS v_commission_count = ROW_COUNT;

    RETURN jsonb_build_object(
        'commune_codes_rotated', v_commune_count,
        'commission_codes_rotated', v_commission_count
    );
END;
$$;
REVOKE ALL ON FUNCTION public.mandat2027_admin_rotate_all_codes() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mandat2027_admin_rotate_all_codes() TO authenticated;

-- ============================================================================
-- 5.11 Évolutions v4.0 : Vote P2 Pour/Contre/Abstention auto-Top3,
--      Étape 4 lecture élus & Étape 5 Plan de mandat définitif
-- ============================================================================

-- 1. Colonnes de vote détaillé pour le conseil municipal (Étape 2)
ALTER TABLE public.mandat2027_propositions ADD COLUMN IF NOT EXISTS voix_commune_contre integer;
ALTER TABLE public.mandat2027_propositions ADD COLUMN IF NOT EXISTS voix_commune_abstention integer;
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'mandat2027_propositions_voix_contre_check') THEN
        ALTER TABLE public.mandat2027_propositions ADD CONSTRAINT mandat2027_propositions_voix_contre_check CHECK (voix_commune_contre IS NULL OR voix_commune_contre >= 0);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'mandat2027_propositions_voix_abstention_check') THEN
        ALTER TABLE public.mandat2027_propositions ADD CONSTRAINT mandat2027_propositions_voix_abstention_check CHECK (voix_commune_abstention IS NULL OR voix_commune_abstention >= 0);
    END IF;
END $$;

-- 2. Phase 5 (Plan de mandat définitif) dans la configuration
ALTER TABLE public.mandat2027_config DROP CONSTRAINT IF EXISTS mandat2027_config_phase_globale_check;
ALTER TABLE public.mandat2027_config ADD CONSTRAINT mandat2027_config_phase_globale_check CHECK (phase_globale BETWEEN 1 AND 5);
ALTER TABLE public.mandat2027_config ADD COLUMN IF NOT EXISTS date_debut_phase5 timestamptz;

CREATE OR REPLACE FUNCTION public.mandat2027_resolve_phase(p_thematique text)
RETURNS integer
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_cfg public.mandat2027_config%ROWTYPE;
    v_override text;
    v_phase integer;
BEGIN
    SELECT * INTO v_cfg FROM public.mandat2027_config WHERE id = 'global';
    IF NOT FOUND THEN
        RETURN 1;
    END IF;

    IF p_thematique IS NOT NULL AND v_cfg.phase_overrides ? p_thematique THEN
        v_override := v_cfg.phase_overrides ->> p_thematique;
        IF v_override IN ('1', '2', '3', '4', '5') THEN
            RETURN v_override::integer;
        END IF;
    END IF;

    IF v_cfg.mode_pilotage = 'dates' THEN
        v_phase := 1;
        IF v_cfg.date_debut_phase2 IS NOT NULL AND now() >= v_cfg.date_debut_phase2 THEN
            v_phase := 2;
        END IF;
        IF v_cfg.date_debut_phase3 IS NOT NULL AND now() >= v_cfg.date_debut_phase3 THEN
            v_phase := 3;
        END IF;
        IF v_cfg.date_debut_phase4 IS NOT NULL AND now() >= v_cfg.date_debut_phase4 THEN
            v_phase := 4;
        END IF;
        IF v_cfg.date_debut_phase5 IS NOT NULL AND now() >= v_cfg.date_debut_phase5 THEN
            v_phase := 5;
        END IF;
        RETURN v_phase;
    END IF;

    RETURN COALESCE(v_cfg.phase_globale, 1);
END;
$$;

CREATE OR REPLACE FUNCTION public.mandat2027_get_phases_state()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_cfg public.mandat2027_config%ROWTYPE;
    v_themes text[] := ARRAY[
        'eau_assainissement', 'environnement_energie', 'enfance_jeunesse_solidarite',
        'sport_culture', 'mobilite', 'economie', 'tourisme', 'gemapi',
        'batiment_travaux', 'dechets', 'cooperation_mutualisation', 'logement_pvd'
    ];
    v_th text;
    v_eff jsonb := '{}'::jsonb;
BEGIN
    SELECT * INTO v_cfg FROM public.mandat2027_config WHERE id = 'global';
    FOREACH v_th IN ARRAY v_themes LOOP
        v_eff := v_eff || jsonb_build_object(v_th, public.mandat2027_resolve_phase(v_th));
    END LOOP;

    RETURN jsonb_build_object(
        'mode_pilotage', COALESCE(v_cfg.mode_pilotage, 'manuel'),
        'phase_globale', COALESCE(v_cfg.phase_globale, 1),
        'date_debut_phase2', v_cfg.date_debut_phase2,
        'date_debut_phase3', v_cfg.date_debut_phase3,
        'date_debut_phase4', v_cfg.date_debut_phase4,
        'date_debut_phase5', v_cfg.date_debut_phase5,
        'phase_overrides', COALESCE(v_cfg.phase_overrides, '{}'::jsonb),
        'commission_live_theme', v_cfg.commission_live_theme,
        'commission_live_open', COALESCE(v_cfg.commission_live_open, false),
        'effective_phases', v_eff
    );
END;
$$;

-- 3. Mise à jour du catalogue Étape 2 + vote détaillé avec enregistrement automatique du Top 3
CREATE OR REPLACE FUNCTION public.mandat2027_get_commune_phase2_catalog(
    p_commune text,
    p_thematique text,
    p_code text
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_commune text := trim(coalesce(p_commune, ''));
    v_theme text := trim(coalesce(p_thematique, ''));
    v_items jsonb;
    v_valide_par text;
BEGIN
    IF public.mandat2027_resolve_phase(v_theme) <> 2 THEN
        RAISE EXCEPTION 'La consolidation communale (Étape 2) n''est pas ouverte pour cette thématique.';
    END IF;

    IF NOT public.mandat2027_verify_commune_code(v_commune, p_code) THEN
        RAISE EXCEPTION 'Code d''accès communal invalide pour %.', v_commune;
    END IF;

    SELECT b.valide_par INTO v_valide_par
    FROM public.mandat2027_paniers_communes b
    WHERE b.commune = v_commune AND b.thematique = v_theme
    ORDER BY b.rang ASC
    LIMIT 1;

    SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb)
    INTO v_items
    FROM (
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
            p.origine_phase,
            p.voix_commune_assemblee,
            p.voix_commune_contre,
            p.voix_commune_abstention,
            EXISTS (
                SELECT 1 FROM public.mandat2027_paniers_communes b
                WHERE b.proposition_id = p.id AND b.commune = v_commune AND b.thematique = v_theme
            ) AS in_my_commune_basket,
            (
                SELECT b.rang FROM public.mandat2027_paniers_communes b
                WHERE b.proposition_id = p.id AND b.commune = v_commune AND b.thematique = v_theme
                LIMIT 1
            ) AS my_commune_rang
        FROM public.mandat2027_propositions p
        WHERE p.commune = v_commune
          AND p.thematique = v_theme
          AND p.statut = 'active'
        ORDER BY COALESCE(p.voix_commune_assemblee, 0) DESC, (COALESCE(p.voix_commune_assemblee, 0) - COALESCE(p.voix_commune_contre, 0)) DESC, p.created_at ASC
    ) t;

    RETURN jsonb_build_object(
        'commune', v_commune,
        'thematique', v_theme,
        'valide_par', COALESCE(v_valide_par, ''),
        'items', v_items
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.mandat2027_commune_set_vote_detail(
    p_commune text,
    p_thematique text,
    p_code text,
    p_proposition_id uuid,
    p_pour integer,
    p_contre integer,
    p_abstention integer,
    p_valide_par text DEFAULT ''
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_commune text := trim(coalesce(p_commune, ''));
    v_theme text := trim(coalesce(p_thematique, ''));
    v_existing_valide_par text := '';
    v_valide_par text := '';
    v_top3_ids uuid[] := '{}';
    v_pid uuid;
    v_idx integer := 0;
BEGIN
    IF public.mandat2027_resolve_phase(v_theme) <> 2 THEN
        RAISE EXCEPTION 'La consolidation communale (Étape 2) n''est pas ouverte pour cette thématique.';
    END IF;
    IF NOT public.mandat2027_verify_commune_code(v_commune, p_code) THEN
        RAISE EXCEPTION 'Code d''accès communal invalide.';
    END IF;
    IF (p_pour IS NOT NULL AND p_pour < 0)
       OR (p_contre IS NOT NULL AND p_contre < 0)
       OR (p_abstention IS NOT NULL AND p_abstention < 0) THEN
        RAISE EXCEPTION 'Les nombres de voix doivent être positifs ou nuls.';
    END IF;

    UPDATE public.mandat2027_propositions
    SET voix_commune_assemblee = p_pour,
        voix_commune_contre = p_contre,
        voix_commune_abstention = p_abstention
    WHERE id = p_proposition_id
      AND commune = v_commune
      AND thematique = v_theme
      AND statut = 'active';

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Proposition introuvable pour cette commune et cette thématique.';
    END IF;

    SELECT b.valide_par INTO v_existing_valide_par
    FROM public.mandat2027_paniers_communes b
    WHERE b.commune = v_commune AND b.thematique = v_theme
    ORDER BY b.rang ASC
    LIMIT 1;

    v_valide_par := COALESCE(NULLIF(trim(coalesce(p_valide_par, '')), ''), NULLIF(trim(coalesce(v_existing_valide_par, '')), ''), 'Vote conseil municipal');

    SELECT COALESCE(array_agg(sub.id ORDER BY sub.ord), '{}')
    INTO v_top3_ids
    FROM (
        SELECT
            p.id,
            ROW_NUMBER() OVER (
                ORDER BY COALESCE(p.voix_commune_assemblee, 0) DESC,
                         (COALESCE(p.voix_commune_assemblee, 0) - COALESCE(p.voix_commune_contre, 0)) DESC,
                         COALESCE(b.rang, 99) ASC,
                         p.created_at ASC
            ) AS ord
        FROM public.mandat2027_propositions p
        LEFT JOIN public.mandat2027_paniers_communes b
               ON b.proposition_id = p.id AND b.commune = v_commune AND b.thematique = v_theme
        WHERE p.commune = v_commune
          AND p.thematique = v_theme
          AND p.statut = 'active'
          AND COALESCE(p.voix_commune_assemblee, 0) > 0
        LIMIT 3
    ) sub;

    DELETE FROM public.mandat2027_paniers_communes
    WHERE commune = v_commune AND thematique = v_theme;

    FOREACH v_pid IN ARRAY v_top3_ids LOOP
        v_idx := v_idx + 1;
        INSERT INTO public.mandat2027_paniers_communes (commune, thematique, proposition_id, rang, valide_par, updated_at)
        VALUES (v_commune, v_theme, v_pid, v_idx, v_valide_par, now());
    END LOOP;

    RETURN jsonb_build_object(
        'id', p_proposition_id,
        'voix_commune_assemblee', p_pour,
        'voix_commune_contre', p_contre,
        'voix_commune_abstention', p_abstention,
        'top3_ids', to_jsonb(v_top3_ids)
    );
END;
$$;

-- 4. RPC publiques Étape 4 & Étape 5 (sans code commission)
CREATE OR REPLACE FUNCTION public.mandat2027_get_commission_public_top3(p_thematique text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_theme text := trim(coalesce(p_thematique, ''));
    v_phase integer;
    v_items jsonb;
BEGIN
    v_phase := public.mandat2027_resolve_phase(v_theme);
    IF v_phase NOT IN (4, 5) THEN
        RAISE EXCEPTION 'La consultation publique du Top 3 commission n''est ouverte qu''à partir de l''Étape 4.';
    END IF;

    SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb)
    INTO v_items
    FROM (
        SELECT
            p.id,
            p.thematique,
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
            COALESCE((
                SELECT COUNT(*)::bigint
                FROM public.mandat2027_paniers_communes b
                WHERE b.proposition_id = p.id
            ), 0) AS communes_count,
            a.rang_commission,
            CASE WHEN v_phase = 5 THEN COALESCE(a.est_competence, '') ELSE '' END AS est_competence,
            CASE WHEN v_phase = 5 THEN COALESCE(a.enjeux_servis, '{}'::text[]) ELSE '{}'::text[] END AS enjeux_servis,
            CASE WHEN v_phase = 5 THEN COALESCE(a.coherent_financier, '') ELSE '' END AS coherent_financier,
            CASE WHEN v_phase = 5 THEN COALESCE(a.decision, '') ELSE '' END AS decision,
            CASE WHEN v_phase = 5 THEN COALESCE(a.indicateurs_valides, '') ELSE '' END AS indicateurs_valides,
            CASE WHEN v_phase = 5 THEN COALESCE(a.commentaire, '') ELSE '' END AS commentaire
        FROM public.mandat2027_propositions p
        JOIN public.mandat2027_arbitrages_commission a ON a.proposition_id = p.id
        WHERE p.thematique = v_theme
          AND p.statut = 'active'
          AND a.retenue_top3 = true
        ORDER BY COALESCE(a.rang_commission, 99) ASC, p.created_at ASC
    ) t;

    RETURN jsonb_build_object(
        'phase', v_phase,
        'thematique', v_theme,
        'items', v_items
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.mandat2027_get_plan_mandat_definitif()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_phases jsonb;
    v_items jsonb;
BEGIN
    v_phases := public.mandat2027_get_phases_state();

    SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb)
    INTO v_items
    FROM (
        SELECT
            p.id,
            p.thematique,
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
            COALESCE((
                SELECT COUNT(*)::bigint
                FROM public.mandat2027_paniers_communes b
                WHERE b.proposition_id = p.id
            ), 0) AS communes_count,
            a.rang_commission,
            COALESCE(a.est_competence, '') AS est_competence,
            COALESCE(a.enjeux_servis, '{}'::text[]) AS enjeux_servis,
            COALESCE(a.coherent_financier, '') AS coherent_financier,
            COALESCE(a.decision, '') AS decision,
            COALESCE(a.indicateurs_valides, '') AS indicateurs_valides,
            COALESCE(a.commentaire, '') AS commentaire
        FROM public.mandat2027_propositions p
        JOIN public.mandat2027_arbitrages_commission a ON a.proposition_id = p.id
        WHERE p.statut = 'active'
          AND a.retenue_top3 = true
          AND public.mandat2027_resolve_phase(p.thematique) = 5
        ORDER BY p.thematique ASC, COALESCE(a.rang_commission, 99) ASC, p.created_at ASC
    ) t;

    RETURN jsonb_build_object(
        'phases_state', v_phases,
        'items', v_items
    );
END;
$$;

GRANT EXECUTE ON FUNCTION public.mandat2027_commune_set_vote_detail(text, text, text, uuid, integer, integer, integer, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mandat2027_get_commission_public_top3(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mandat2027_get_plan_mandat_definitif() TO anon, authenticated;

-- ============================================================================
-- 5.12 Évolutions v4.1 : Propositions non retenues (transparence Étape 5)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.mandat2027_get_commission_public_top3(p_thematique text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_theme text := trim(coalesce(p_thematique, ''));
    v_phase integer;
    v_items jsonb;
    v_non_retenues jsonb := '[]'::jsonb;
BEGIN
    v_phase := public.mandat2027_resolve_phase(v_theme);
    IF v_phase NOT IN (4, 5) THEN
        RAISE EXCEPTION 'La consultation publique du Top 3 commission n''est ouverte qu''à partir de l''Étape 4.';
    END IF;

    SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb)
    INTO v_items
    FROM (
        SELECT
            p.id,
            p.thematique,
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
            COALESCE((
                SELECT COUNT(*)::bigint
                FROM public.mandat2027_paniers_communes b
                WHERE b.proposition_id = p.id
            ), 0) AS communes_count,
            a.rang_commission,
            CASE WHEN v_phase = 5 THEN COALESCE(a.est_competence, '') ELSE '' END AS est_competence,
            CASE WHEN v_phase = 5 THEN COALESCE(a.enjeux_servis, '{}'::text[]) ELSE '{}'::text[] END AS enjeux_servis,
            CASE WHEN v_phase = 5 THEN COALESCE(a.coherent_financier, '') ELSE '' END AS coherent_financier,
            CASE WHEN v_phase = 5 THEN COALESCE(a.decision, '') ELSE '' END AS decision,
            CASE WHEN v_phase = 5 THEN COALESCE(a.indicateurs_valides, '') ELSE '' END AS indicateurs_valides,
            CASE WHEN v_phase = 5 THEN COALESCE(a.commentaire, '') ELSE '' END AS commentaire
        FROM public.mandat2027_propositions p
        JOIN public.mandat2027_arbitrages_commission a ON a.proposition_id = p.id
        WHERE p.thematique = v_theme
          AND p.statut = 'active'
          AND a.retenue_top3 = true
        ORDER BY COALESCE(a.rang_commission, 99) ASC, p.created_at ASC
    ) t;

    IF v_phase = 5 THEN
        SELECT COALESCE(jsonb_agg(row_to_json(nr)), '[]'::jsonb)
        INTO v_non_retenues
        FROM (
            SELECT
                p.id,
                p.intitule,
                p.description,
                p.cout_investissement,
                p.echeance,
                COALESCE(a.est_competence, '') AS est_competence,
                COALESCE(a.coherent_financier, '') AS coherent_financier,
                COALESCE(a.decision, '') AS decision,
                COALESCE(a.commentaire, '') AS commentaire
            FROM public.mandat2027_propositions p
            JOIN public.mandat2027_arbitrages_commission a ON a.proposition_id = p.id
            WHERE p.thematique = v_theme
              AND p.statut = 'active'
              AND COALESCE(a.retenue_top3, false) = false
              AND (
                  COALESCE(a.decision, '') <> ''
                  OR COALESCE(a.commentaire, '') <> ''
                  OR COALESCE(a.est_competence, '') <> ''
                  OR COALESCE(a.coherent_financier, '') <> ''
              )
            ORDER BY a.updated_at DESC
        ) nr;
    END IF;

    RETURN jsonb_build_object(
        'phase', v_phase,
        'thematique', v_theme,
        'items', v_items,
        'non_retenues', v_non_retenues
    );
END;
$$;

-- ============================================================================
-- 5.13 Évolutions v4.4 : Uniformisation Étape 2 = Étape 3 (vote séparé du Top 3)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.mandat2027_commune_set_vote_detail(
    p_commune text,
    p_thematique text,
    p_code text,
    p_proposition_id uuid,
    p_pour integer,
    p_contre integer,
    p_abstention integer,
    p_valide_par text DEFAULT '',
    p_auto_top3 boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_commune text := trim(coalesce(p_commune, ''));
    v_theme text := trim(coalesce(p_thematique, ''));
    v_existing_valide_par text := '';
    v_valide_par text := '';
    v_top3_ids uuid[] := '{}';
    v_pid uuid;
    v_idx integer := 0;
BEGIN
    IF public.mandat2027_resolve_phase(v_theme) <> 2 THEN
        RAISE EXCEPTION 'La consolidation communale (Étape 2) n''est pas ouverte pour cette thématique.';
    END IF;
    IF NOT public.mandat2027_verify_commune_code(v_commune, p_code) THEN
        RAISE EXCEPTION 'Code d''accès communal invalide.';
    END IF;
    IF (p_pour IS NOT NULL AND p_pour < 0)
       OR (p_contre IS NOT NULL AND p_contre < 0)
       OR (p_abstention IS NOT NULL AND p_abstention < 0) THEN
        RAISE EXCEPTION 'Les nombres de voix doivent être positifs ou nuls.';
    END IF;

    UPDATE public.mandat2027_propositions
    SET voix_commune_assemblee = p_pour,
        voix_commune_contre = p_contre,
        voix_commune_abstention = p_abstention
    WHERE id = p_proposition_id
      AND commune = v_commune
      AND thematique = v_theme
      AND statut = 'active';

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Proposition introuvable pour cette commune et cette thématique.';
    END IF;

    IF p_auto_top3 THEN
        SELECT b.valide_par INTO v_existing_valide_par
        FROM public.mandat2027_paniers_communes b
        WHERE b.commune = v_commune AND b.thematique = v_theme
        ORDER BY b.rang ASC
        LIMIT 1;

        v_valide_par := COALESCE(NULLIF(trim(coalesce(p_valide_par, '')), ''), NULLIF(trim(coalesce(v_existing_valide_par, '')), ''), 'Vote conseil municipal');

        SELECT COALESCE(array_agg(sub.id ORDER BY sub.ord), '{}')
        INTO v_top3_ids
        FROM (
            SELECT
                p.id,
                ROW_NUMBER() OVER (
                    ORDER BY COALESCE(p.voix_commune_assemblee, 0) DESC,
                             (COALESCE(p.voix_commune_assemblee, 0) - COALESCE(p.voix_commune_contre, 0)) DESC,
                             COALESCE(b.rang, 99) ASC,
                             p.created_at ASC
                ) AS ord
            FROM public.mandat2027_propositions p
            LEFT JOIN public.mandat2027_paniers_communes b
                   ON b.proposition_id = p.id AND b.commune = v_commune AND b.thematique = v_theme
            WHERE p.commune = v_commune
              AND p.thematique = v_theme
              AND p.statut = 'active'
              AND COALESCE(p.voix_commune_assemblee, 0) > 0
            LIMIT 3
        ) sub;

        DELETE FROM public.mandat2027_paniers_communes
        WHERE commune = v_commune AND thematique = v_theme;

        FOREACH v_pid IN ARRAY v_top3_ids LOOP
            v_idx := v_idx + 1;
            INSERT INTO public.mandat2027_paniers_communes (commune, thematique, proposition_id, rang, valide_par, updated_at)
            VALUES (v_commune, v_theme, v_pid, v_idx, v_valide_par, now());
        END LOOP;
    END IF;

    RETURN jsonb_build_object(
        'id', p_proposition_id,
        'voix_commune_assemblee', p_pour,
        'voix_commune_contre', p_contre,
        'voix_commune_abstention', p_abstention
    );
END;
$$;
GRANT EXECUTE ON FUNCTION public.mandat2027_commune_set_vote_detail(text, text, text, uuid, integer, integer, integer, text, boolean) TO anon, authenticated;


-- ============================================================================
-- 6. Évolutions v5.0 : Démarche en 4 étapes, Instance municipale, Adhésion %,
--    Analyse de faisabilité (Admin) et Plan de mandat (lecture libre)
-- ============================================================================

ALTER TABLE public.mandat2027_propositions ALTER COLUMN elu_id DROP NOT NULL;

ALTER TABLE public.mandat2027_config DROP CONSTRAINT IF EXISTS mandat2027_config_phase_globale_check;
ALTER TABLE public.mandat2027_config ADD CONSTRAINT mandat2027_config_phase_globale_check CHECK (phase_globale BETWEEN 1 AND 4);
ALTER TABLE public.mandat2027_config ADD COLUMN IF NOT EXISTS commission_access_code text NOT NULL DEFAULT ('EPCI-' || upper(substr(encode(gen_random_bytes(4), 'hex'), 1, 6)));

CREATE TABLE IF NOT EXISTS public.mandat2027_commission_sessions (
    thematique text PRIMARY KEY,
    date_commission date,
    nb_presents integer CHECK (nb_presents IS NULL OR nb_presents >= 1),
    updated_at timestamptz NOT NULL DEFAULT now(),
    is_test boolean NOT NULL DEFAULT false
);

ALTER TABLE public.mandat2027_commission_sessions ENABLE ROW LEVEL SECURITY;
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'mandat2027_commission_sessions' AND policyname = 'mandat2027_admin_all_commission_sessions'
    ) THEN
        CREATE POLICY mandat2027_admin_all_commission_sessions
            ON public.mandat2027_commission_sessions
            FOR ALL TO authenticated
            USING (lower(coalesce((select auth.jwt()) ->> 'email', '')) IN ('admin2@ccmvr.fr', 'admin@ccmvr.fr'))
            WITH CHECK (lower(coalesce((select auth.jwt()) ->> 'email', '')) IN ('admin2@ccmvr.fr', 'admin@ccmvr.fr'));
    END IF;
END $$;

ALTER TABLE public.mandat2027_arbitrages_commission ADD COLUMN IF NOT EXISTS nb_adhesions integer;
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'mandat2027_arbitrages_commission_nb_adhesions_check') THEN
        ALTER TABLE public.mandat2027_arbitrages_commission ADD CONSTRAINT mandat2027_arbitrages_commission_nb_adhesions_check CHECK (nb_adhesions IS NULL OR nb_adhesions >= 0);
    END IF;
END $$;

CREATE OR REPLACE FUNCTION public.mandat2027_resolve_phase(p_thematique text)
RETURNS integer
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_cfg public.mandat2027_config%ROWTYPE;
    v_override text;
    v_phase integer;
BEGIN
    SELECT * INTO v_cfg FROM public.mandat2027_config WHERE id = 'global';
    IF NOT FOUND THEN
        RETURN 1;
    END IF;

    IF p_thematique IS NOT NULL AND v_cfg.phase_overrides ? p_thematique THEN
        v_override := v_cfg.phase_overrides ->> p_thematique;
        IF v_override IN ('1', '2', '3', '4') THEN
            RETURN v_override::integer;
        END IF;
    END IF;

    IF v_cfg.mode_pilotage = 'dates' THEN
        v_phase := 1;
        IF v_cfg.date_debut_phase2 IS NOT NULL AND now() >= v_cfg.date_debut_phase2 THEN
            v_phase := 2;
        END IF;
        IF v_cfg.date_debut_phase3 IS NOT NULL AND now() >= v_cfg.date_debut_phase3 THEN
            v_phase := 3;
        END IF;
        IF v_cfg.date_debut_phase4 IS NOT NULL AND now() >= v_cfg.date_debut_phase4 THEN
            v_phase := 4;
        END IF;
        RETURN v_phase;
    END IF;

    RETURN LEAST(GREATEST(COALESCE(v_cfg.phase_globale, 1), 1), 4);
END;
$$;

CREATE OR REPLACE FUNCTION public.mandat2027_get_phases_state()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_cfg public.mandat2027_config%ROWTYPE;
    v_themes text[] := ARRAY[
        'eau_assainissement', 'environnement_energie', 'enfance_jeunesse_solidarite',
        'sport_culture', 'mobilite', 'economie', 'tourisme', 'gemapi',
        'batiment_travaux', 'dechets', 'cooperation_mutualisation', 'logement_pvd'
    ];
    v_th text;
    v_eff jsonb := '{}'::jsonb;
BEGIN
    SELECT * INTO v_cfg FROM public.mandat2027_config WHERE id = 'global';
    FOREACH v_th IN ARRAY v_themes LOOP
        v_eff := v_eff || jsonb_build_object(v_th, public.mandat2027_resolve_phase(v_th));
    END LOOP;

    RETURN jsonb_build_object(
        'mode_pilotage', COALESCE(v_cfg.mode_pilotage, 'manuel'),
        'phase_globale', LEAST(GREATEST(COALESCE(v_cfg.phase_globale, 1), 1), 4),
        'date_debut_phase2', v_cfg.date_debut_phase2,
        'date_debut_phase3', v_cfg.date_debut_phase3,
        'date_debut_phase4', v_cfg.date_debut_phase4,
        'phase_overrides', COALESCE(v_cfg.phase_overrides, '{}'::jsonb),
        'effective_phases', v_eff
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.mandat2027_verify_commission_global_code(p_code text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.mandat2027_config c
        WHERE c.id = 'global'
          AND upper(trim(c.commission_access_code)) = upper(trim(coalesce(p_code, '')))
    );
$$;

CREATE OR REPLACE FUNCTION public.mandat2027_get_commune_overview(
    p_commune text,
    p_code text
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_commune text := trim(coalesce(p_commune, ''));
    v_phases jsonb;
    v_overview jsonb;
    v_themes text[] := ARRAY[
        'eau_assainissement', 'environnement_energie', 'enfance_jeunesse_solidarite',
        'sport_culture', 'mobilite', 'economie', 'tourisme', 'gemapi',
        'batiment_travaux', 'dechets', 'cooperation_mutualisation', 'logement_pvd'
    ];
BEGIN
    IF NOT public.mandat2027_verify_commune_code(v_commune, p_code) THEN
        RAISE EXCEPTION 'Mot de passe communal invalide pour %.', v_commune;
    END IF;

    v_phases := public.mandat2027_get_phases_state();

    SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb)
    INTO v_overview
    FROM (
        SELECT
            th AS thematique,
            public.mandat2027_resolve_phase(th) AS phase,
            (
                SELECT COUNT(*)::bigint
                FROM public.mandat2027_propositions p
                WHERE p.thematique = th AND p.commune = v_commune AND p.statut = 'active'
            ) AS commune_fiches_count,
            CASE WHEN public.mandat2027_resolve_phase(th) = 4 THEN (
                SELECT COUNT(*)::bigint
                FROM public.mandat2027_arbitrages_commission a
                JOIN public.mandat2027_propositions p ON p.id = a.proposition_id
                WHERE a.thematique = th AND a.retenue_top3 = true AND p.statut = 'active'
            ) ELSE 0 END AS axes_count
        FROM unnest(v_themes) AS th
    ) t;

    RETURN jsonb_build_object(
        'commune', v_commune,
        'phases', v_phases,
        'overview', v_overview
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.mandat2027_get_commune_theme_fiches(
    p_commune text,
    p_thematique text,
    p_code text
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_commune text := trim(coalesce(p_commune, ''));
    v_theme text := trim(coalesce(p_thematique, ''));
    v_phase integer;
    v_items jsonb;
BEGIN
    IF NOT public.mandat2027_verify_commune_code(v_commune, p_code) THEN
        RAISE EXCEPTION 'Mot de passe communal invalide pour %.', v_commune;
    END IF;

    v_phase := public.mandat2027_resolve_phase(v_theme);
    IF v_phase <> 1 THEN
        RAISE EXCEPTION 'La saisie en instance municipale (Étape 1) n''est plus ouverte pour cette thématique.';
    END IF;

    SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb)
    INTO v_items
    FROM (
        SELECT
            p.id,
            p.commune,
            p.thematique,
            p.auteur_nom AS rapporteur,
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
            p.created_at
        FROM public.mandat2027_propositions p
        WHERE p.commune = v_commune
          AND p.thematique = v_theme
          AND p.statut = 'active'
        ORDER BY p.created_at ASC
    ) t;

    RETURN jsonb_build_object(
        'commune', v_commune,
        'thematique', v_theme,
        'items', v_items
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.mandat2027_commune_add_fiche(
    p_commune text,
    p_thematique text,
    p_code text,
    p_rapporteur text,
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
    v_commune text := trim(coalesce(p_commune, ''));
    v_theme text := trim(coalesce(p_thematique, ''));
    v_rapporteur text := COALESCE(NULLIF(trim(coalesce(p_rapporteur, '')), ''), 'Instance municipale');
    v_count integer;
    v_next_rang integer;
    v_id uuid;
    v_created timestamptz;
BEGIN
    IF NOT public.mandat2027_verify_commune_code(v_commune, p_code) THEN
        RAISE EXCEPTION 'Mot de passe communal invalide pour %.', v_commune;
    END IF;

    IF public.mandat2027_resolve_phase(v_theme) <> 1 THEN
        RAISE EXCEPTION 'La saisie en instance municipale (Étape 1) n''est plus ouverte pour cette thématique.';
    END IF;

    PERFORM pg_advisory_xact_lock(hashtext(v_commune || '|' || v_theme));

    SELECT COUNT(*)::integer INTO v_count
    FROM public.mandat2027_propositions
    WHERE commune = v_commune AND thematique = v_theme AND statut = 'active';

    IF v_count >= 3 THEN
        RAISE EXCEPTION 'Votre commune a déjà créé le maximum de 3 fiches action pour cette thématique.';
    END IF;

    IF trim(coalesce(p_intitule, '')) = '' OR trim(coalesce(p_description, '')) = '' OR trim(coalesce(p_besoin_publics, '')) = '' THEN
        RAISE EXCEPTION 'Les champs obligatoires de la fiche action doivent être renseignés.';
    END IF;

    INSERT INTO public.mandat2027_propositions (
        commune, thematique, elu_id, auteur_nom, intitule, description,
        besoin_publics, portee_communes, communes_concernees,
        cout_investissement, cout_fonctionnement, financements,
        acteurs_associer, acteurs_autres, echeance, indicateurs,
        statut, origine_phase
    )
    VALUES (
        v_commune, v_theme, NULL, v_rapporteur,
        left(trim(p_intitule), 120), trim(p_description), trim(p_besoin_publics),
        COALESCE(NULLIF(p_portee_communes, ''), 'notre_commune'), COALESCE(p_communes_concernees, '{}'),
        COALESCE(NULLIF(p_cout_investissement, ''), 'Je ne sais pas'), COALESCE(NULLIF(p_cout_fonctionnement, ''), 'Je ne sais pas'),
        trim(coalesce(p_financements, '')), COALESCE(p_acteurs_associer, '{}'), trim(coalesce(p_acteurs_autres, '')),
        COALESCE(NULLIF(p_echeance, ''), '2029-2030'), trim(coalesce(p_indicateurs, '')),
        'active', 1
    )
    RETURNING id, created_at INTO v_id, v_created;

    SELECT COALESCE(MAX(rang), 0) + 1 INTO v_next_rang
    FROM public.mandat2027_paniers_communes
    WHERE commune = v_commune AND thematique = v_theme;

    IF v_next_rang <= 3 THEN
        INSERT INTO public.mandat2027_paniers_communes (commune, thematique, proposition_id, rang, valide_par, updated_at)
        VALUES (v_commune, v_theme, v_id, v_next_rang, v_rapporteur, now())
        ON CONFLICT DO NOTHING;
    END IF;

    RETURN jsonb_build_object('id', v_id, 'created_at', v_created);
END;
$$;

CREATE OR REPLACE FUNCTION public.mandat2027_commune_update_fiche(
    p_commune text,
    p_thematique text,
    p_code text,
    p_proposition_id uuid,
    p_rapporteur text,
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
    v_commune text := trim(coalesce(p_commune, ''));
    v_theme text := trim(coalesce(p_thematique, ''));
    v_rapporteur text := COALESCE(NULLIF(trim(coalesce(p_rapporteur, '')), ''), 'Instance municipale');
BEGIN
    IF NOT public.mandat2027_verify_commune_code(v_commune, p_code) THEN
        RAISE EXCEPTION 'Mot de passe communal invalide pour %.', v_commune;
    END IF;

    IF public.mandat2027_resolve_phase(v_theme) <> 1 THEN
        RAISE EXCEPTION 'La modification des fiches n''est possible qu''à l''Étape 1 (Instance municipale).';
    END IF;

    IF trim(coalesce(p_intitule, '')) = '' OR trim(coalesce(p_description, '')) = '' OR trim(coalesce(p_besoin_publics, '')) = '' THEN
        RAISE EXCEPTION 'Les champs obligatoires de la fiche action doivent être renseignés.';
    END IF;

    UPDATE public.mandat2027_propositions
    SET auteur_nom = v_rapporteur,
        intitule = left(trim(p_intitule), 120),
        description = trim(p_description),
        besoin_publics = trim(p_besoin_publics),
        portee_communes = COALESCE(NULLIF(p_portee_communes, ''), 'notre_commune'),
        communes_concernees = COALESCE(p_communes_concernees, '{}'),
        cout_investissement = COALESCE(NULLIF(p_cout_investissement, ''), 'Je ne sais pas'),
        cout_fonctionnement = COALESCE(NULLIF(p_cout_fonctionnement, ''), 'Je ne sais pas'),
        financements = trim(coalesce(p_financements, '')),
        acteurs_associer = COALESCE(p_acteurs_associer, '{}'),
        acteurs_autres = trim(coalesce(p_acteurs_autres, '')),
        echeance = COALESCE(NULLIF(p_echeance, ''), '2029-2030'),
        indicateurs = trim(coalesce(p_indicateurs, ''))
    WHERE id = p_proposition_id
      AND commune = v_commune
      AND thematique = v_theme
      AND statut = 'active';

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Fiche introuvable pour cette commune et cette thématique.';
    END IF;

    UPDATE public.mandat2027_paniers_communes
    SET valide_par = v_rapporteur, updated_at = now()
    WHERE proposition_id = p_proposition_id AND commune = v_commune AND thematique = v_theme;

    RETURN jsonb_build_object('updated', true, 'id', p_proposition_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.mandat2027_commune_delete_fiche(
    p_commune text,
    p_thematique text,
    p_code text,
    p_proposition_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_commune text := trim(coalesce(p_commune, ''));
    v_theme text := trim(coalesce(p_thematique, ''));
BEGIN
    IF NOT public.mandat2027_verify_commune_code(v_commune, p_code) THEN
        RAISE EXCEPTION 'Mot de passe communal invalide pour %.', v_commune;
    END IF;

    IF public.mandat2027_resolve_phase(v_theme) <> 1 THEN
        RAISE EXCEPTION 'La suppression d''une fiche n''est possible qu''à l''Étape 1 (Instance municipale).';
    END IF;

    DELETE FROM public.mandat2027_propositions
    WHERE id = p_proposition_id
      AND commune = v_commune
      AND thematique = v_theme
      AND statut = 'active';

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Fiche introuvable pour cette commune et cette thématique.';
    END IF;

    PERFORM public.mandat2027_resequence_basket(v_commune, v_theme);

    RETURN jsonb_build_object('deleted', true, 'id', p_proposition_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.mandat2027_commission_recompute_top3(p_thematique text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_theme text := trim(coalesce(p_thematique, ''));
    v_top3_ids uuid[] := '{}';
    v_pid uuid;
    v_idx integer := 0;
BEGIN
    SELECT COALESCE(array_agg(sub.id ORDER BY sub.ord), '{}')
    INTO v_top3_ids
    FROM (
        SELECT
            p.id,
            ROW_NUMBER() OVER (
                ORDER BY COALESCE(a.nb_adhesions, 0) DESC,
                         COALESCE(a.rang_commission, 99) ASC,
                         (SELECT COUNT(*) FROM public.mandat2027_paniers_communes b WHERE b.proposition_id = p.id) DESC,
                         p.created_at ASC
            ) AS ord
        FROM public.mandat2027_propositions p
        JOIN public.mandat2027_arbitrages_commission a ON a.proposition_id = p.id
        WHERE p.thematique = v_theme
          AND p.statut = 'active'
          AND COALESCE(a.nb_adhesions, 0) > 0
        LIMIT 3
    ) sub;

    UPDATE public.mandat2027_arbitrages_commission
    SET retenue_top3 = false,
        rang_commission = NULL,
        updated_at = now()
    WHERE thematique = v_theme
      AND NOT (proposition_id = ANY(v_top3_ids));

    FOREACH v_pid IN ARRAY v_top3_ids LOOP
        v_idx := v_idx + 1;
        UPDATE public.mandat2027_arbitrages_commission
        SET retenue_top3 = true,
            rang_commission = v_idx,
            updated_at = now()
        WHERE proposition_id = v_pid;
    END LOOP;
END;
$$;

CREATE OR REPLACE FUNCTION public.mandat2027_get_commission_overview(p_code text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_phases jsonb;
    v_overview jsonb;
    v_themes text[] := ARRAY[
        'eau_assainissement', 'environnement_energie', 'enfance_jeunesse_solidarite',
        'sport_culture', 'mobilite', 'economie', 'tourisme', 'gemapi',
        'batiment_travaux', 'dechets', 'cooperation_mutualisation', 'logement_pvd'
    ];
BEGIN
    IF NOT public.mandat2027_verify_commission_global_code(p_code) THEN
        RAISE EXCEPTION 'Mot de passe des commissions EPCI invalide.';
    END IF;

    v_phases := public.mandat2027_get_phases_state();

    SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb)
    INTO v_overview
    FROM (
        SELECT
            th AS thematique,
            public.mandat2027_resolve_phase(th) AS phase,
            (
                SELECT COUNT(*)::bigint
                FROM public.mandat2027_propositions p
                WHERE p.thematique = th AND p.statut = 'active'
                  AND (
                      EXISTS (SELECT 1 FROM public.mandat2027_paniers_communes b WHERE b.proposition_id = p.id)
                      OR p.origine_phase IN (1, 2, 3)
                  )
            ) AS fiches_count,
            (
                SELECT COUNT(*)::bigint
                FROM public.mandat2027_arbitrages_commission a
                JOIN public.mandat2027_propositions p ON p.id = a.proposition_id
                WHERE a.thematique = th AND a.retenue_top3 = true AND p.statut = 'active'
            ) AS top3_count,
            (SELECT cs.date_commission FROM public.mandat2027_commission_sessions cs WHERE cs.thematique = th) AS date_commission,
            (SELECT cs.nb_presents FROM public.mandat2027_commission_sessions cs WHERE cs.thematique = th) AS nb_presents
        FROM unnest(v_themes) AS th
    ) t;

    RETURN jsonb_build_object(
        'phases', v_phases,
        'overview', v_overview
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.mandat2027_get_commission_session_v2(
    p_thematique text,
    p_code text
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_theme text := trim(coalesce(p_thematique, ''));
    v_phase integer;
    v_date date;
    v_presents integer;
    v_items jsonb;
BEGIN
    IF NOT public.mandat2027_verify_commission_global_code(p_code) THEN
        RAISE EXCEPTION 'Mot de passe des commissions EPCI invalide.';
    END IF;

    v_phase := public.mandat2027_resolve_phase(v_theme);
    IF v_phase <> 2 THEN
        RAISE EXCEPTION 'La séance de commission EPCI (Étape 2) n''est pas ouverte pour cette thématique.';
    END IF;

    SELECT cs.date_commission, cs.nb_presents
    INTO v_date, v_presents
    FROM public.mandat2027_commission_sessions cs
    WHERE cs.thematique = v_theme;

    SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb)
    INTO v_items
    FROM (
        SELECT
            p.id,
            p.commune,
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
            p.origine_phase,
            p.created_at,
            COALESCE((
                SELECT COUNT(DISTINCT b.commune)::bigint
                FROM public.mandat2027_paniers_communes b
                WHERE b.proposition_id = p.id
            ), 0) AS communes_count,
            COALESCE((
                SELECT array_agg(DISTINCT b.commune ORDER BY b.commune ASC)
                FROM public.mandat2027_paniers_communes b
                WHERE b.proposition_id = p.id
            ), '{}'::text[]) AS communes_list,
            a.nb_adhesions,
            CASE
                WHEN COALESCE(v_presents, 0) > 0 AND a.nb_adhesions IS NOT NULL
                THEN ROUND((a.nb_adhesions::numeric / v_presents::numeric) * 100)::integer
                ELSE NULL
            END AS pct_adhesion,
            COALESCE(a.retenue_top3, false) AS retenue_top3,
            a.rang_commission
        FROM public.mandat2027_propositions p
        LEFT JOIN public.mandat2027_arbitrages_commission a ON a.proposition_id = p.id
        WHERE p.thematique = v_theme
          AND p.statut = 'active'
          AND (
              EXISTS (SELECT 1 FROM public.mandat2027_paniers_communes b WHERE b.proposition_id = p.id)
              OR p.origine_phase IN (1, 2)
          )
        ORDER BY COALESCE(a.nb_adhesions, -1) DESC, COALESCE(a.rang_commission, 99) ASC, communes_count DESC, p.created_at ASC
    ) t;

    RETURN jsonb_build_object(
        'phase', v_phase,
        'thematique', v_theme,
        'date_commission', v_date,
        'nb_presents', v_presents,
        'items', v_items
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.mandat2027_commission_save_session_meta(
    p_thematique text,
    p_code text,
    p_date_commission date,
    p_nb_presents integer
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_theme text := trim(coalesce(p_thematique, ''));
    v_max_adh integer := 0;
BEGIN
    IF NOT public.mandat2027_verify_commission_global_code(p_code) THEN
        RAISE EXCEPTION 'Mot de passe des commissions EPCI invalide.';
    END IF;
    IF public.mandat2027_resolve_phase(v_theme) <> 2 THEN
        RAISE EXCEPTION 'La séance de commission EPCI (Étape 2) n''est pas ouverte pour cette thématique.';
    END IF;
    IF p_date_commission IS NULL THEN
        RAISE EXCEPTION 'Veuillez renseigner la date de la commission.';
    END IF;
    IF p_nb_presents IS NULL OR p_nb_presents < 1 THEN
        RAISE EXCEPTION 'Le nombre de personnes présentes doit être au moins égal à 1.';
    END IF;

    SELECT COALESCE(MAX(a.nb_adhesions), 0) INTO v_max_adh
    FROM public.mandat2027_arbitrages_commission a
    JOIN public.mandat2027_propositions p ON p.id = a.proposition_id
    WHERE a.thematique = v_theme AND p.statut = 'active';

    IF p_nb_presents < v_max_adh THEN
        RAISE EXCEPTION 'Le nombre de personnes présentes (%) ne peut pas être inférieur au maximum d''adhésions déjà saisi (%).', p_nb_presents, v_max_adh;
    END IF;

    INSERT INTO public.mandat2027_commission_sessions (thematique, date_commission, nb_presents, updated_at)
    VALUES (v_theme, p_date_commission, p_nb_presents, now())
    ON CONFLICT (thematique) DO UPDATE
    SET date_commission = EXCLUDED.date_commission,
        nb_presents = EXCLUDED.nb_presents,
        updated_at = now();

    RETURN jsonb_build_object(
        'thematique', v_theme,
        'date_commission', p_date_commission,
        'nb_presents', p_nb_presents
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.mandat2027_commission_set_adhesion(
    p_thematique text,
    p_code text,
    p_proposition_id uuid,
    p_nb_adhesions integer
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_theme text := trim(coalesce(p_thematique, ''));
    v_date date;
    v_presents integer;
BEGIN
    IF NOT public.mandat2027_verify_commission_global_code(p_code) THEN
        RAISE EXCEPTION 'Mot de passe des commissions EPCI invalide.';
    END IF;
    IF public.mandat2027_resolve_phase(v_theme) <> 2 THEN
        RAISE EXCEPTION 'La séance de commission EPCI (Étape 2) n''est pas ouverte pour cette thématique.';
    END IF;

    SELECT cs.date_commission, cs.nb_presents
    INTO v_date, v_presents
    FROM public.mandat2027_commission_sessions cs
    WHERE cs.thematique = v_theme;

    IF v_date IS NULL OR COALESCE(v_presents, 0) < 1 THEN
        RAISE EXCEPTION 'Veuillez d''abord renseigner la date de la commission et le nombre de personnes présentes.';
    END IF;

    IF p_nb_adhesions IS NOT NULL AND (p_nb_adhesions < 0 OR p_nb_adhesions > v_presents) THEN
        RAISE EXCEPTION 'Le nombre d''adhésions (%) doit être compris entre 0 et le nombre de présents (%).', p_nb_adhesions, v_presents;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM public.mandat2027_propositions p
        WHERE p.id = p_proposition_id AND p.thematique = v_theme AND p.statut = 'active'
    ) THEN
        RAISE EXCEPTION 'Fiche action introuvable pour cette commission.';
    END IF;

    INSERT INTO public.mandat2027_arbitrages_commission (
        proposition_id, thematique, nb_adhesions, updated_at
    )
    VALUES (p_proposition_id, v_theme, p_nb_adhesions, now())
    ON CONFLICT (proposition_id) DO UPDATE
    SET nb_adhesions = EXCLUDED.nb_adhesions,
        updated_at = now();

    PERFORM public.mandat2027_commission_recompute_top3(v_theme);

    RETURN jsonb_build_object(
        'proposition_id', p_proposition_id,
        'nb_adhesions', p_nb_adhesions,
        'nb_presents', v_presents
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.mandat2027_commission_reorder_top3_v2(
    p_thematique text,
    p_code text,
    p_ordered_ids uuid[]
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_theme text := trim(coalesce(p_thematique, ''));
    v_ids uuid[] := COALESCE(p_ordered_ids, '{}');
    v_pid uuid;
    v_idx integer := 0;
BEGIN
    IF NOT public.mandat2027_verify_commission_global_code(p_code) THEN
        RAISE EXCEPTION 'Mot de passe des commissions EPCI invalide.';
    END IF;
    IF public.mandat2027_resolve_phase(v_theme) <> 2 THEN
        RAISE EXCEPTION 'La séance de commission EPCI (Étape 2) n''est pas ouverte pour cette thématique.';
    END IF;
    IF cardinality(v_ids) > 3 THEN
        RAISE EXCEPTION 'La sélection est limitée à 3 actions.';
    END IF;

    FOREACH v_pid IN ARRAY v_ids LOOP
        v_idx := v_idx + 1;
        UPDATE public.mandat2027_arbitrages_commission
        SET rang_commission = v_idx, updated_at = now()
        WHERE proposition_id = v_pid AND thematique = v_theme AND retenue_top3 = true;
    END LOOP;

    RETURN jsonb_build_object('reordered', v_idx);
END;
$$;

CREATE OR REPLACE FUNCTION public.mandat2027_commission_create_or_merge_v2(
    p_thematique text,
    p_code text,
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
    p_indicateurs text,
    p_nb_adhesions integer DEFAULT NULL,
    p_source_ids uuid[] DEFAULT '{}'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_theme text := trim(coalesce(p_thematique, ''));
    v_sources uuid[] := COALESCE(p_source_ids, '{}');
    v_sid uuid;
    v_new_id uuid;
    v_merged_count integer := 0;
    v_basket record;
    v_presents integer;
    v_date date;
BEGIN
    IF NOT public.mandat2027_verify_commission_global_code(p_code) THEN
        RAISE EXCEPTION 'Mot de passe des commissions EPCI invalide.';
    END IF;
    IF public.mandat2027_resolve_phase(v_theme) <> 2 THEN
        RAISE EXCEPTION 'La séance de commission EPCI (Étape 2) n''est pas ouverte pour cette thématique.';
    END IF;
    IF trim(coalesce(p_intitule, '')) = '' OR trim(coalesce(p_description, '')) = '' OR trim(coalesce(p_besoin_publics, '')) = '' THEN
        RAISE EXCEPTION 'Les champs obligatoires de la fiche action doivent être renseignés.';
    END IF;

    IF p_nb_adhesions IS NOT NULL THEN
        SELECT cs.date_commission, cs.nb_presents INTO v_date, v_presents
        FROM public.mandat2027_commission_sessions cs WHERE cs.thematique = v_theme;
        IF v_date IS NULL OR COALESCE(v_presents, 0) < 1 THEN
            RAISE EXCEPTION 'Veuillez d''abord renseigner la date de la commission et le nombre de personnes présentes.';
        END IF;
        IF p_nb_adhesions < 0 OR p_nb_adhesions > v_presents THEN
            RAISE EXCEPTION 'Le nombre d''adhésions (%) doit être compris entre 0 et %.', p_nb_adhesions, v_presents;
        END IF;
    END IF;

    FOREACH v_sid IN ARRAY v_sources LOOP
        IF NOT EXISTS (
            SELECT 1 FROM public.mandat2027_propositions p
            WHERE p.id = v_sid AND p.thematique = v_theme AND p.statut = 'active'
        ) THEN
            RAISE EXCEPTION 'Une fiche source à regrouper est invalide pour cette commission.';
        END IF;
    END LOOP;

    INSERT INTO public.mandat2027_propositions (
        commune, thematique, elu_id, auteur_nom, intitule, description,
        besoin_publics, portee_communes, communes_concernees,
        cout_investissement, cout_fonctionnement, financements,
        acteurs_associer, acteurs_autres, echeance, indicateurs,
        statut, origine_phase
    )
    VALUES (
        'Commission EPCI', v_theme, NULL, 'Commission EPCI',
        left(trim(p_intitule), 120), trim(p_description), trim(p_besoin_publics),
        COALESCE(NULLIF(p_portee_communes, ''), 'toutes_communes'), COALESCE(p_communes_concernees, '{}'),
        COALESCE(NULLIF(p_cout_investissement, ''), 'Je ne sais pas'), COALESCE(NULLIF(p_cout_fonctionnement, ''), 'Je ne sais pas'),
        trim(coalesce(p_financements, '')), COALESCE(p_acteurs_associer, '{}'), trim(coalesce(p_acteurs_autres, '')),
        COALESCE(NULLIF(p_echeance, ''), '2029-2030'), trim(coalesce(p_indicateurs, '')),
        'active', 2
    )
    RETURNING id INTO v_new_id;

    FOREACH v_sid IN ARRAY v_sources LOOP
        FOR v_basket IN
            SELECT id, commune, thematique
            FROM public.mandat2027_paniers_communes
            WHERE proposition_id = v_sid
        LOOP
            IF EXISTS (
                SELECT 1 FROM public.mandat2027_paniers_communes
                WHERE commune = v_basket.commune AND thematique = v_basket.thematique AND proposition_id = v_new_id
            ) THEN
                DELETE FROM public.mandat2027_paniers_communes WHERE id = v_basket.id;
                PERFORM public.mandat2027_resequence_basket(v_basket.commune, v_basket.thematique);
            ELSE
                UPDATE public.mandat2027_paniers_communes SET proposition_id = v_new_id WHERE id = v_basket.id;
            END IF;
        END LOOP;

        UPDATE public.mandat2027_propositions
        SET statut = 'fusionnee', merged_into_id = v_new_id
        WHERE id = v_sid;

        v_merged_count := v_merged_count + 1;
    END LOOP;

    IF p_nb_adhesions IS NOT NULL THEN
        INSERT INTO public.mandat2027_arbitrages_commission (proposition_id, thematique, nb_adhesions, updated_at)
        VALUES (v_new_id, v_theme, p_nb_adhesions, now())
        ON CONFLICT (proposition_id) DO UPDATE SET nb_adhesions = EXCLUDED.nb_adhesions, updated_at = now();
    END IF;

    PERFORM public.mandat2027_commission_recompute_top3(v_theme);

    RETURN jsonb_build_object('id', v_new_id, 'merged_count', v_merged_count);
END;
$$;

CREATE OR REPLACE FUNCTION public.mandat2027_get_public_plan_overview()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_phases jsonb;
    v_overview jsonb;
    v_themes text[] := ARRAY[
        'eau_assainissement', 'environnement_energie', 'enfance_jeunesse_solidarite',
        'sport_culture', 'mobilite', 'economie', 'tourisme', 'gemapi',
        'batiment_travaux', 'dechets', 'cooperation_mutualisation', 'logement_pvd'
    ];
BEGIN
    v_phases := public.mandat2027_get_phases_state();

    SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb)
    INTO v_overview
    FROM (
        SELECT
            th AS thematique,
            public.mandat2027_resolve_phase(th) AS phase,
            CASE WHEN public.mandat2027_resolve_phase(th) = 4 THEN (
                SELECT COUNT(*)::bigint
                FROM public.mandat2027_arbitrages_commission a
                JOIN public.mandat2027_propositions p ON p.id = a.proposition_id
                WHERE a.thematique = th AND a.retenue_top3 = true AND p.statut = 'active'
            ) ELSE 0 END AS axes_count
        FROM unnest(v_themes) AS th
    ) t;

    RETURN jsonb_build_object(
        'phases', v_phases,
        'overview', v_overview
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.mandat2027_get_commission_public_top3(p_thematique text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_theme text := trim(coalesce(p_thematique, ''));
    v_phase integer;
    v_date date;
    v_presents integer;
    v_items jsonb;
    v_non_retenues jsonb := '[]'::jsonb;
BEGIN
    v_phase := public.mandat2027_resolve_phase(v_theme);
    IF v_phase <> 4 THEN
        RAISE EXCEPTION 'La consultation publique du Plan de mandat n''est ouverte qu''à l''Étape 4 (à partir du 15/05).';
    END IF;

    SELECT cs.date_commission, cs.nb_presents
    INTO v_date, v_presents
    FROM public.mandat2027_commission_sessions cs
    WHERE cs.thematique = v_theme;

    SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb)
    INTO v_items
    FROM (
        SELECT
            p.id,
            p.thematique,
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
            COALESCE((
                SELECT COUNT(DISTINCT b.commune)::bigint
                FROM public.mandat2027_paniers_communes b
                WHERE b.proposition_id = p.id
            ), 0) AS communes_count,
            COALESCE((
                SELECT array_agg(DISTINCT b.commune ORDER BY b.commune ASC)
                FROM public.mandat2027_paniers_communes b
                WHERE b.proposition_id = p.id
            ), '{}'::text[]) AS communes_list,
            a.rang_commission,
            a.nb_adhesions,
            v_presents AS nb_presents,
            CASE
                WHEN COALESCE(v_presents, 0) > 0 AND a.nb_adhesions IS NOT NULL
                THEN ROUND((a.nb_adhesions::numeric / v_presents::numeric) * 100)::integer
                ELSE NULL
            END AS pct_adhesion,
            COALESCE(a.est_competence, '') AS est_competence,
            COALESCE(a.enjeux_servis, '{}'::text[]) AS enjeux_servis,
            COALESCE(a.coherent_financier, '') AS coherent_financier,
            COALESCE(a.decision, '') AS decision,
            COALESCE(a.indicateurs_valides, '') AS indicateurs_valides,
            COALESCE(a.commentaire, '') AS commentaire
        FROM public.mandat2027_propositions p
        JOIN public.mandat2027_arbitrages_commission a ON a.proposition_id = p.id
        WHERE p.thematique = v_theme
          AND p.statut = 'active'
          AND a.retenue_top3 = true
        ORDER BY COALESCE(a.rang_commission, 99) ASC, p.created_at ASC
    ) t;

    SELECT COALESCE(jsonb_agg(row_to_json(nr)), '[]'::jsonb)
    INTO v_non_retenues
    FROM (
        SELECT
            p.id,
            p.intitule,
            p.description,
            p.cout_investissement,
            p.echeance,
            a.nb_adhesions,
            CASE
                WHEN COALESCE(v_presents, 0) > 0 AND a.nb_adhesions IS NOT NULL
                THEN ROUND((a.nb_adhesions::numeric / v_presents::numeric) * 100)::integer
                ELSE NULL
            END AS pct_adhesion,
            COALESCE(a.est_competence, '') AS est_competence,
            COALESCE(a.coherent_financier, '') AS coherent_financier,
            COALESCE(a.decision, '') AS decision,
            COALESCE(a.commentaire, '') AS commentaire
        FROM public.mandat2027_propositions p
        JOIN public.mandat2027_arbitrages_commission a ON a.proposition_id = p.id
        WHERE p.thematique = v_theme
          AND p.statut = 'active'
          AND COALESCE(a.retenue_top3, false) = false
          AND (
              COALESCE(a.decision, '') <> ''
              OR COALESCE(a.commentaire, '') <> ''
              OR COALESCE(a.est_competence, '') <> ''
              OR COALESCE(a.coherent_financier, '') <> ''
          )
        ORDER BY COALESCE(a.nb_adhesions, 0) DESC, a.updated_at DESC
    ) nr;

    RETURN jsonb_build_object(
        'phase', v_phase,
        'thematique', v_theme,
        'date_commission', v_date,
        'nb_presents', v_presents,
        'items', v_items,
        'non_retenues', v_non_retenues
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.mandat2027_get_plan_mandat_definitif()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_phases jsonb;
    v_items jsonb;
BEGIN
    v_phases := public.mandat2027_get_phases_state();

    SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb)
    INTO v_items
    FROM (
        SELECT
            p.id,
            p.thematique,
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
            COALESCE((
                SELECT COUNT(DISTINCT b.commune)::bigint
                FROM public.mandat2027_paniers_communes b
                WHERE b.proposition_id = p.id
            ), 0) AS communes_count,
            a.rang_commission,
            a.nb_adhesions,
            cs.nb_presents,
            CASE
                WHEN COALESCE(cs.nb_presents, 0) > 0 AND a.nb_adhesions IS NOT NULL
                THEN ROUND((a.nb_adhesions::numeric / cs.nb_presents::numeric) * 100)::integer
                ELSE NULL
            END AS pct_adhesion,
            COALESCE(a.est_competence, '') AS est_competence,
            COALESCE(a.enjeux_servis, '{}'::text[]) AS enjeux_servis,
            COALESCE(a.coherent_financier, '') AS coherent_financier,
            COALESCE(a.decision, '') AS decision,
            COALESCE(a.indicateurs_valides, '') AS indicateurs_valides,
            COALESCE(a.commentaire, '') AS commentaire
        FROM public.mandat2027_propositions p
        JOIN public.mandat2027_arbitrages_commission a ON a.proposition_id = p.id
        LEFT JOIN public.mandat2027_commission_sessions cs ON cs.thematique = p.thematique
        WHERE p.statut = 'active'
          AND a.retenue_top3 = true
          AND public.mandat2027_resolve_phase(p.thematique) = 4
        ORDER BY p.thematique ASC, COALESCE(a.rang_commission, 99) ASC, p.created_at ASC
    ) t;

    RETURN jsonb_build_object(
        'phases_state', v_phases,
        'items', v_items
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.mandat2027_admin_rotate_all_codes()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_email text := lower(coalesce((select auth.jwt()) ->> 'email', ''));
    v_commune_count integer := 0;
    v_new_comm_code text;
BEGIN
    IF v_email NOT IN ('admin2@ccmvr.fr', 'admin@ccmvr.fr') THEN
        RAISE EXCEPTION 'Accès administrateur requis.';
    END IF;

    UPDATE public.mandat2027_commune_codes
    SET code_acces = 'COM-' || upper(substr(encode(gen_random_bytes(4), 'hex'), 1, 6)),
        updated_at = now()
    WHERE true;
    GET DIAGNOSTICS v_commune_count = ROW_COUNT;

    v_new_comm_code := 'EPCI-' || upper(substr(encode(gen_random_bytes(4), 'hex'), 1, 6));
    UPDATE public.mandat2027_config
    SET commission_access_code = v_new_comm_code,
        updated_at = now()
    WHERE id = 'global';

    RETURN jsonb_build_object(
        'commune_codes_rotated', v_commune_count,
        'commission_access_code', v_new_comm_code
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.mandat2027_admin_recompute_top3(p_thematique text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_email text := lower(coalesce((select auth.jwt()) ->> 'email', ''));
BEGIN
    IF v_email NOT IN ('admin2@ccmvr.fr', 'admin@ccmvr.fr') THEN
        RAISE EXCEPTION 'Accès administrateur requis.';
    END IF;
    PERFORM public.mandat2027_commission_recompute_top3(p_thematique);
    RETURN jsonb_build_object('recomputed', true, 'thematique', trim(coalesce(p_thematique, '')));
END;
$$;

CREATE OR REPLACE FUNCTION public.mandat2027_admin_clear_test_data()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_email text := lower(coalesce((select auth.jwt()) ->> 'email', ''));
    v_del_props integer := 0;
BEGIN
    IF v_email <> 'admin@ccmvr.fr' THEN
        RAISE EXCEPTION 'Action réservée exclusivement à admin@ccmvr.fr.';
    END IF;

    DELETE FROM public.mandat2027_arbitrages_commission
    WHERE is_test = true OR proposition_id IN (SELECT id FROM public.mandat2027_propositions WHERE is_test = true);

    DELETE FROM public.mandat2027_commission_sessions WHERE is_test = true;

    DELETE FROM public.mandat2027_paniers_communes
    WHERE is_test = true OR proposition_id IN (SELECT id FROM public.mandat2027_propositions WHERE is_test = true);

    DELETE FROM public.mandat2027_propositions WHERE is_test = true;
    GET DIAGNOSTICS v_del_props = ROW_COUNT;

    RETURN jsonb_build_object('deleted_propositions', v_del_props);
END;
$$;

CREATE OR REPLACE FUNCTION public.mandat2027_admin_reset_all_data(p_confirmation text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_email text := lower(coalesce((select auth.jwt()) ->> 'email', ''));
BEGIN
    IF v_email <> 'admin@ccmvr.fr' THEN
        RAISE EXCEPTION 'Action réservée exclusivement à admin@ccmvr.fr.';
    END IF;
    IF coalesce(p_confirmation, '') <> 'REINITIALISER' THEN
        RAISE EXCEPTION 'Confirmation invalide : tapez exactement REINITIALISER.';
    END IF;

    DELETE FROM public.mandat2027_arbitrages_commission WHERE true;
    DELETE FROM public.mandat2027_commission_sessions WHERE true;
    DELETE FROM public.mandat2027_votes_commission WHERE true;
    DELETE FROM public.mandat2027_paniers_communes WHERE true;
    DELETE FROM public.mandat2027_soutiens_p1 WHERE true;
    DELETE FROM public.mandat2027_votes WHERE true;
    DELETE FROM public.mandat2027_propositions WHERE true;
    DELETE FROM public.mandat2027_elus WHERE true;

    UPDATE public.mandat2027_config
    SET mode_pilotage = 'manuel',
        phase_globale = 1,
        phase_overrides = '{}'::jsonb,
        commission_live_theme = NULL,
        commission_live_open = false,
        date_debut_phase2 = NULL,
        date_debut_phase3 = NULL,
        date_debut_phase4 = NULL,
        date_debut_phase5 = NULL,
        updated_at = now()
    WHERE id = 'global';

    RETURN jsonb_build_object('reset', true);
END;
$$;

CREATE OR REPLACE FUNCTION public.mandat2027_admin_seed_test_data()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_email text := lower(coalesce((select auth.jwt()) ->> 'email', ''));
    v_communes text[] := ARRAY[
        'Bas-en-Basset', 'Beauzac', 'Boisset', 'La Chapelle-d''Aurec',
        'Les Villettes', 'Malvalette', 'Monistrol-sur-Loire', 'Saint-André-de-Chalencon',
        'Saint-Pal-de-Chalencon', 'Saint-Pal-de-Mons', 'Sainte-Sigolène',
        'Solignac-sous-Roche', 'Tiranges', 'Valprivas'
    ];
    v_themes text[] := ARRAY[
        'eau_assainissement', 'environnement_energie', 'enfance_jeunesse_solidarite',
        'sport_culture', 'mobilite', 'economie', 'tourisme', 'gemapi',
        'batiment_travaux', 'dechets', 'cooperation_mutualisation', 'logement_pvd'
    ];
    v_invests text[] := ARRAY['< 50 k€', '50 à 200 k€', '> 200 k€', 'Je ne sais pas'];
    v_foncts text[] := ARRAY['Aucun', '< 10 k€', '10 à 50 k€', '> 50 k€'];
    v_echs text[] := ARRAY['2026-2028', '2029-2030', '2031-2032'];
    v_publics text[] := ARRAY[
        'Tous les habitants', 'Familles / Enfance / Jeunesse', 'Seniors / Publics fragiles',
        'Communes / Services publics', 'Entreprises / Commerces / Agriculture',
        'Associations / Sport & Culture', 'Visiteurs / Touristes'
    ];
    v_besoins text[] := ARRAY[
        'Créer un nouvel équipement ou service', 'Rénover / moderniser / sécuriser l''existant',
        'Mutualiser des moyens entre communes', 'Transition écologique / énergie / eau',
        'Attractivité économique / emploi / tourisme', 'Mobilité / déplacements / accessibilité',
        'Lien social / solidarité / culture / sport'
    ];
    v_enjeux text[] := ARRAY['Éthique', 'Ambition', 'Conviction', 'Exigence'];
    v_c text;
    v_th text;
    v_ci integer;
    v_ti integer;
    v_nb_fiches integer;
    v_k integer;
    v_prop_id uuid;
    v_props_created integer := 0;
    v_arbs_created integer := 0;
    v_presents integer;
    v_adh integer;
    v_rank integer;
BEGIN
    IF v_email <> 'admin@ccmvr.fr' THEN
        RAISE EXCEPTION 'Action réservée exclusivement à admin@ccmvr.fr.';
    END IF;

    PERFORM public.mandat2027_admin_clear_test_data();

    FOR v_ci IN 1..array_length(v_communes, 1) LOOP
        v_c := v_communes[v_ci];
        FOR v_ti IN 1..array_length(v_themes, 1) LOOP
            v_th := v_themes[v_ti];
            v_nb_fiches := ((v_ci + v_ti) % 4);
            FOR v_k IN 1..v_nb_fiches LOOP
                INSERT INTO public.mandat2027_propositions (
                    commune, thematique, elu_id, auteur_nom, intitule, description,
                    besoin_publics, portee_communes, communes_concernees,
                    cout_investissement, cout_fonctionnement, financements,
                    acteurs_associer, acteurs_autres, echeance, indicateurs,
                    statut, origine_phase, is_test
                )
                VALUES (
                    v_c, v_th, NULL, 'Maire / Bureau des adjoints (test)',
                    left('Action ' || replace(v_th, '_', ' ') || ' #' || v_k || ' — ' || v_c, 80),
                    'Proposition test générée pour valider le parcours 4 étapes : instance municipale, adhésion en commission EPCI et analyse de faisabilité.',
                    'Public : ' || v_publics[((v_ci + v_k) % array_length(v_publics, 1)) + 1] || ' | Besoin : ' || v_besoins[((v_ti + v_k) % array_length(v_besoins, 1)) + 1],
                    CASE WHEN v_k = 1 THEN 'notre_commune' WHEN v_k = 2 THEN 'plusieurs_communes' ELSE 'toutes_communes' END,
                    ARRAY[v_c],
                    v_invests[((v_ci + v_ti + v_k) % 4) + 1],
                    v_foncts[((v_ci + v_k) % 4) + 1],
                    'DETR (État), Département 43',
                    ARRAY['Communes', 'Habitants'],
                    '',
                    v_echs[((v_ci + v_ti + v_k) % 3) + 1],
                    'Nombre de bénéficiaires et réalisations effectives',
                    'active', 1, true
                )
                RETURNING id INTO v_prop_id;

                INSERT INTO public.mandat2027_paniers_communes (
                    commune, thematique, proposition_id, rang, valide_par, updated_at, is_test
                )
                VALUES (v_c, v_th, v_prop_id, v_k, 'Instance municipale (test)', now(), true);

                v_props_created := v_props_created + 1;
            END LOOP;
        END LOOP;
    END LOOP;

    FOR v_ti IN 1..array_length(v_themes, 1) LOOP
        v_th := v_themes[v_ti];
        v_presents := 16 + (v_ti % 9);

        INSERT INTO public.mandat2027_commission_sessions (thematique, date_commission, nb_presents, updated_at, is_test)
        VALUES (v_th, CURRENT_DATE - (12 - v_ti), v_presents, now(), true)
        ON CONFLICT (thematique) DO UPDATE
        SET date_commission = EXCLUDED.date_commission,
            nb_presents = EXCLUDED.nb_presents,
            updated_at = now(),
            is_test = true;

        v_rank := 0;
        FOR v_prop_id IN
            SELECT p.id
            FROM public.mandat2027_propositions p
            WHERE p.thematique = v_th AND p.is_test = true AND p.statut = 'active'
            ORDER BY p.created_at ASC
        LOOP
            v_rank := v_rank + 1;
            v_adh := GREATEST(1, v_presents - ((v_rank * 2 + v_ti) % v_presents));
            INSERT INTO public.mandat2027_arbitrages_commission (
                proposition_id, thematique, nb_adhesions,
                est_competence, enjeux_servis, coherent_financier, decision,
                indicateurs_valides, commentaire, updated_at, is_test
            )
            VALUES (
                v_prop_id, v_th, v_adh,
                CASE WHEN v_rank <= 5 THEN 'Oui' ELSE '' END,
                CASE WHEN v_rank <= 3 THEN ARRAY[v_enjeux[((v_ti + v_rank) % 4) + 1]] ELSE '{}'::text[] END,
                CASE WHEN v_rank <= 3 THEN 'Oui' ELSE '' END,
                CASE WHEN v_rank <= 3 THEN 'Retenue' ELSE '' END,
                'Indicateur de suivi validé (test)',
                CASE WHEN v_rank <= 3 THEN 'Faisabilité technique et financière validée en partenariat techniciens/élus.' ELSE '' END,
                now(), true
            );
            v_arbs_created := v_arbs_created + 1;
        END LOOP;

        PERFORM public.mandat2027_commission_recompute_top3(v_th);
    END LOOP;

    RETURN jsonb_build_object(
        'propositions_created', v_props_created,
        'arbitrages_created', v_arbs_created
    );
END;
$$;

-- ============================================================================
-- 8. Évolutions v5.2 : Départage ex-æquo Top 3 en Étape 2 & Mobilité vierge en test
-- ============================================================================

ALTER TABLE public.mandat2027_commission_sessions
    ADD COLUMN IF NOT EXISTS top3_tie_resolved boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION public.mandat2027_get_commission_session_v2(
    p_thematique text,
    p_code text
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_theme text := trim(coalesce(p_thematique, ''));
    v_phase integer;
    v_date date;
    v_presents integer;
    v_tie_resolved boolean := false;
    v_items jsonb;
BEGIN
    IF NOT public.mandat2027_verify_commission_global_code(p_code) THEN
        RAISE EXCEPTION 'Mot de passe des commissions EPCI invalide.';
    END IF;

    v_phase := public.mandat2027_resolve_phase(v_theme);
    IF v_phase <> 2 THEN
        RAISE EXCEPTION 'La séance de commission EPCI (Étape 2) n''est pas ouverte pour cette thématique.';
    END IF;

    SELECT cs.date_commission, cs.nb_presents, COALESCE(cs.top3_tie_resolved, false)
    INTO v_date, v_presents, v_tie_resolved
    FROM public.mandat2027_commission_sessions cs
    WHERE cs.thematique = v_theme;

    SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb)
    INTO v_items
    FROM (
        SELECT
            p.id,
            p.commune,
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
            p.origine_phase,
            p.created_at,
            COALESCE((
                SELECT COUNT(DISTINCT b.commune)::bigint
                FROM public.mandat2027_paniers_communes b
                WHERE b.proposition_id = p.id
            ), 0) AS communes_count,
            COALESCE((
                SELECT array_agg(DISTINCT b.commune ORDER BY b.commune ASC)
                FROM public.mandat2027_paniers_communes b
                WHERE b.proposition_id = p.id
            ), '{}'::text[]) AS communes_list,
            a.nb_adhesions,
            CASE
                WHEN COALESCE(v_presents, 0) > 0 AND a.nb_adhesions IS NOT NULL
                THEN ROUND((a.nb_adhesions::numeric / v_presents::numeric) * 100)::integer
                ELSE NULL
            END AS pct_adhesion,
            COALESCE(a.retenue_top3, false) AS retenue_top3,
            a.rang_commission
        FROM public.mandat2027_propositions p
        LEFT JOIN public.mandat2027_arbitrages_commission a ON a.proposition_id = p.id
        WHERE p.thematique = v_theme
          AND p.statut = 'active'
          AND (
              EXISTS (SELECT 1 FROM public.mandat2027_paniers_communes b WHERE b.proposition_id = p.id)
              OR p.origine_phase IN (1, 2)
          )
        ORDER BY COALESCE(a.nb_adhesions, -1) DESC, COALESCE(a.rang_commission, 99) ASC, communes_count DESC, p.created_at ASC
    ) t;

    RETURN jsonb_build_object(
        'phase', v_phase,
        'thematique', v_theme,
        'date_commission', v_date,
        'nb_presents', v_presents,
        'top3_tie_resolved', COALESCE(v_tie_resolved, false),
        'items', v_items
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.mandat2027_commission_set_adhesion(
    p_thematique text,
    p_code text,
    p_proposition_id uuid,
    p_nb_adhesions integer
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_theme text := trim(coalesce(p_thematique, ''));
    v_date date;
    v_presents integer;
BEGIN
    IF NOT public.mandat2027_verify_commission_global_code(p_code) THEN
        RAISE EXCEPTION 'Mot de passe des commissions EPCI invalide.';
    END IF;
    IF public.mandat2027_resolve_phase(v_theme) <> 2 THEN
        RAISE EXCEPTION 'La séance de commission EPCI (Étape 2) n''est pas ouverte pour cette thématique.';
    END IF;

    SELECT cs.date_commission, cs.nb_presents
    INTO v_date, v_presents
    FROM public.mandat2027_commission_sessions cs
    WHERE cs.thematique = v_theme;

    IF v_date IS NULL OR COALESCE(v_presents, 0) < 1 THEN
        RAISE EXCEPTION 'Veuillez d''abord renseigner la date de la commission et le nombre de personnes présentes.';
    END IF;

    IF p_nb_adhesions IS NOT NULL AND (p_nb_adhesions < 0 OR p_nb_adhesions > v_presents) THEN
        RAISE EXCEPTION 'Le nombre d''adhésions (%) doit être compris entre 0 et le nombre de présents (%).', p_nb_adhesions, v_presents;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM public.mandat2027_propositions p
        WHERE p.id = p_proposition_id AND p.thematique = v_theme AND p.statut = 'active'
    ) THEN
        RAISE EXCEPTION 'Fiche action introuvable pour cette commission.';
    END IF;

    INSERT INTO public.mandat2027_arbitrages_commission (
        proposition_id, thematique, nb_adhesions, updated_at
    )
    VALUES (p_proposition_id, v_theme, p_nb_adhesions, now())
    ON CONFLICT (proposition_id) DO UPDATE
    SET nb_adhesions = EXCLUDED.nb_adhesions,
        updated_at = now();

    UPDATE public.mandat2027_commission_sessions
    SET top3_tie_resolved = false,
        updated_at = now()
    WHERE thematique = v_theme;

    PERFORM public.mandat2027_commission_recompute_top3(v_theme);

    RETURN jsonb_build_object(
        'proposition_id', p_proposition_id,
        'nb_adhesions', p_nb_adhesions,
        'nb_presents', v_presents
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.mandat2027_commission_choose_top3(
    p_thematique text,
    p_code text,
    p_chosen_ids uuid[]
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_theme text := trim(coalesce(p_thematique, ''));
    v_ids uuid[] := COALESCE(p_chosen_ids, '{}');
    v_pid uuid;
    v_idx integer := 0;
    v_seen uuid[] := '{}';
BEGIN
    IF NOT public.mandat2027_verify_commission_global_code(p_code) THEN
        RAISE EXCEPTION 'Mot de passe des commissions EPCI invalide.';
    END IF;
    IF public.mandat2027_resolve_phase(v_theme) <> 2 THEN
        RAISE EXCEPTION 'La séance de commission EPCI (Étape 2) n''est pas ouverte pour cette thématique.';
    END IF;
    IF cardinality(v_ids) < 1 OR cardinality(v_ids) > 3 THEN
        RAISE EXCEPTION 'Vous devez sélectionner entre 1 et 3 actions pour le Top 3.';
    END IF;

    FOREACH v_pid IN ARRAY v_ids LOOP
        IF v_pid = ANY(v_seen) THEN
            RAISE EXCEPTION 'Une même action ne peut pas être sélectionnée deux fois.';
        END IF;
        IF NOT EXISTS (
            SELECT 1
            FROM public.mandat2027_propositions p
            JOIN public.mandat2027_arbitrages_commission a ON a.proposition_id = p.id
            WHERE p.id = v_pid
              AND p.thematique = v_theme
              AND p.statut = 'active'
              AND COALESCE(a.nb_adhesions, 0) > 0
        ) THEN
            RAISE EXCEPTION 'Action invalide ou sans adhésion pour cette thématique.';
        END IF;
        v_seen := array_append(v_seen, v_pid);
    END LOOP;

    UPDATE public.mandat2027_arbitrages_commission
    SET retenue_top3 = false,
        rang_commission = NULL,
        updated_at = now()
    WHERE thematique = v_theme;

    FOREACH v_pid IN ARRAY v_ids LOOP
        v_idx := v_idx + 1;
        UPDATE public.mandat2027_arbitrages_commission
        SET retenue_top3 = true,
            rang_commission = v_idx,
            updated_at = now()
        WHERE proposition_id = v_pid AND thematique = v_theme;
    END LOOP;

    UPDATE public.mandat2027_commission_sessions
    SET top3_tie_resolved = true,
        updated_at = now()
    WHERE thematique = v_theme;

    RETURN jsonb_build_object(
        'thematique', v_theme,
        'chosen_count', v_idx,
        'top3_tie_resolved', true
    );
END;
$$;
GRANT EXECUTE ON FUNCTION public.mandat2027_commission_choose_top3(text, text, uuid[]) TO anon, authenticated;

GRANT EXECUTE ON FUNCTION public.mandat2027_resolve_phase(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mandat2027_get_phases_state() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mandat2027_verify_commune_code(text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mandat2027_verify_commission_global_code(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mandat2027_get_commune_overview(text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mandat2027_get_commune_theme_fiches(text, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mandat2027_commune_add_fiche(text, text, text, text, text, text, text, text, text[], text, text, text, text[], text, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mandat2027_commune_update_fiche(text, text, text, uuid, text, text, text, text, text, text[], text, text, text, text[], text, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mandat2027_commune_delete_fiche(text, text, text, uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mandat2027_get_commission_overview(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mandat2027_get_commission_session_v2(text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mandat2027_commission_save_session_meta(text, text, date, integer) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mandat2027_commission_set_adhesion(text, text, uuid, integer) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mandat2027_commission_reorder_top3_v2(text, text, uuid[]) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mandat2027_commission_create_or_merge_v2(text, text, text, text, text, text, text[], text, text, text, text[], text, text, text, integer, uuid[]) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mandat2027_get_public_plan_overview() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mandat2027_get_commission_public_top3(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mandat2027_get_plan_mandat_definitif() TO anon, authenticated;

REVOKE ALL ON FUNCTION public.mandat2027_admin_rotate_all_codes() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mandat2027_admin_rotate_all_codes() TO authenticated;
REVOKE ALL ON FUNCTION public.mandat2027_admin_recompute_top3(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mandat2027_admin_recompute_top3(text) TO authenticated;
REVOKE ALL ON FUNCTION public.mandat2027_admin_clear_test_data() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mandat2027_admin_clear_test_data() TO authenticated;
REVOKE ALL ON FUNCTION public.mandat2027_admin_reset_all_data(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mandat2027_admin_reset_all_data(text) TO authenticated;
REVOKE ALL ON FUNCTION public.mandat2027_admin_seed_test_data() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mandat2027_admin_seed_test_data() TO authenticated;

-- ============================================================================
-- 7. Évolutions v5.1 : pgcrypto (extensions), parcours Étape 2,
--    partenariat techniciens / élus (Étape 3) et jeu de test réaliste
-- ============================================================================

ALTER TABLE public.mandat2027_arbitrages_commission
    ADD COLUMN IF NOT EXISTS avis_technicien text NOT NULL DEFAULT '';
ALTER TABLE public.mandat2027_arbitrages_commission
    ADD COLUMN IF NOT EXISTS commentaire_technicien text NOT NULL DEFAULT '';
ALTER TABLE public.mandat2027_arbitrages_commission
    ADD COLUMN IF NOT EXISTS commentaire_elu text NOT NULL DEFAULT '';

CREATE OR REPLACE FUNCTION public.mandat2027_admin_rotate_all_codes()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
    v_email text := lower(coalesce((select auth.jwt()) ->> 'email', ''));
    v_commune_count integer := 0;
    v_new_comm_code text;
BEGIN
    IF v_email NOT IN ('admin2@ccmvr.fr', 'admin@ccmvr.fr') THEN
        RAISE EXCEPTION 'Accès administrateur requis.';
    END IF;

    UPDATE public.mandat2027_commune_codes
    SET code_acces = 'COM-' || upper(substr(encode(extensions.gen_random_bytes(4), 'hex'), 1, 6)),
        updated_at = now()
    WHERE true;
    GET DIAGNOSTICS v_commune_count = ROW_COUNT;

    v_new_comm_code := 'EPCI-' || upper(substr(encode(extensions.gen_random_bytes(4), 'hex'), 1, 6));
    UPDATE public.mandat2027_config
    SET commission_access_code = v_new_comm_code,
        updated_at = now()
    WHERE id = 'global';

    RETURN jsonb_build_object(
        'commune_codes_rotated', v_commune_count,
        'commission_access_code', v_new_comm_code
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.mandat2027_get_commission_themes_public()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_phases jsonb;
    v_overview jsonb;
    v_themes text[] := ARRAY[
        'eau_assainissement', 'environnement_energie', 'enfance_jeunesse_solidarite',
        'sport_culture', 'mobilite', 'economie', 'tourisme', 'gemapi',
        'batiment_travaux', 'dechets', 'cooperation_mutualisation', 'logement_pvd'
    ];
BEGIN
    v_phases := public.mandat2027_get_phases_state();

    SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb)
    INTO v_overview
    FROM (
        SELECT
            th AS thematique,
            public.mandat2027_resolve_phase(th) AS phase,
            (
                SELECT COUNT(*)::bigint
                FROM public.mandat2027_propositions p
                WHERE p.thematique = th AND p.statut = 'active'
                  AND (
                      EXISTS (SELECT 1 FROM public.mandat2027_paniers_communes b WHERE b.proposition_id = p.id)
                      OR p.origine_phase IN (1, 2, 3)
                  )
            ) AS fiches_count,
            (
                SELECT COUNT(*)::bigint
                FROM public.mandat2027_arbitrages_commission a
                JOIN public.mandat2027_propositions p ON p.id = a.proposition_id
                WHERE a.thematique = th AND a.retenue_top3 = true AND p.statut = 'active'
            ) AS top3_count,
            EXISTS (
                SELECT 1
                FROM public.mandat2027_commission_sessions cs
                WHERE cs.thematique = th
                  AND cs.date_commission IS NOT NULL
                  AND COALESCE(cs.nb_presents, 0) >= 1
            ) AS session_configured
        FROM unnest(v_themes) AS th
    ) t;

    RETURN jsonb_build_object(
        'phases', v_phases,
        'overview', v_overview
    );
END;
$$;
GRANT EXECUTE ON FUNCTION public.mandat2027_get_commission_themes_public() TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.mandat2027_get_commission_public_top3(p_thematique text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_theme text := trim(coalesce(p_thematique, ''));
    v_phase integer;
    v_date date;
    v_presents integer;
    v_items jsonb;
    v_non_retenues jsonb := '[]'::jsonb;
BEGIN
    v_phase := public.mandat2027_resolve_phase(v_theme);
    IF v_phase <> 4 THEN
        RAISE EXCEPTION 'La consultation publique du Plan de mandat n''est ouverte qu''à l''Étape 4 (à partir du 15/05).';
    END IF;

    SELECT cs.date_commission, cs.nb_presents
    INTO v_date, v_presents
    FROM public.mandat2027_commission_sessions cs
    WHERE cs.thematique = v_theme;

    SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb)
    INTO v_items
    FROM (
        SELECT
            p.id,
            p.thematique,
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
            COALESCE((
                SELECT COUNT(DISTINCT b.commune)::bigint
                FROM public.mandat2027_paniers_communes b
                WHERE b.proposition_id = p.id
            ), 0) AS communes_count,
            COALESCE((
                SELECT array_agg(DISTINCT b.commune ORDER BY b.commune ASC)
                FROM public.mandat2027_paniers_communes b
                WHERE b.proposition_id = p.id
            ), '{}'::text[]) AS communes_list,
            a.rang_commission,
            a.nb_adhesions,
            v_presents AS nb_presents,
            CASE
                WHEN COALESCE(v_presents, 0) > 0 AND a.nb_adhesions IS NOT NULL
                THEN ROUND((a.nb_adhesions::numeric / v_presents::numeric) * 100)::integer
                ELSE NULL
            END AS pct_adhesion,
            COALESCE(a.est_competence, '') AS est_competence,
            COALESCE(a.enjeux_servis, '{}'::text[]) AS enjeux_servis,
            COALESCE(a.coherent_financier, '') AS coherent_financier,
            COALESCE(a.avis_technicien, '') AS avis_technicien,
            COALESCE(a.commentaire_technicien, '') AS commentaire_technicien,
            COALESCE(a.decision, '') AS decision,
            COALESCE(a.commentaire_elu, '') AS commentaire_elu,
            COALESCE(a.indicateurs_valides, '') AS indicateurs_valides,
            COALESCE(a.commentaire, '') AS commentaire
        FROM public.mandat2027_propositions p
        JOIN public.mandat2027_arbitrages_commission a ON a.proposition_id = p.id
        WHERE p.thematique = v_theme
          AND p.statut = 'active'
          AND a.retenue_top3 = true
        ORDER BY COALESCE(a.rang_commission, 99) ASC, p.created_at ASC
    ) t;

    SELECT COALESCE(jsonb_agg(row_to_json(nr)), '[]'::jsonb)
    INTO v_non_retenues
    FROM (
        SELECT
            p.id,
            p.intitule,
            p.description,
            p.cout_investissement,
            p.echeance,
            a.nb_adhesions,
            CASE
                WHEN COALESCE(v_presents, 0) > 0 AND a.nb_adhesions IS NOT NULL
                THEN ROUND((a.nb_adhesions::numeric / v_presents::numeric) * 100)::integer
                ELSE NULL
            END AS pct_adhesion,
            COALESCE(a.est_competence, '') AS est_competence,
            COALESCE(a.coherent_financier, '') AS coherent_financier,
            COALESCE(a.avis_technicien, '') AS avis_technicien,
            COALESCE(a.commentaire_technicien, '') AS commentaire_technicien,
            COALESCE(a.decision, '') AS decision,
            COALESCE(a.commentaire_elu, '') AS commentaire_elu,
            COALESCE(a.commentaire, '') AS commentaire
        FROM public.mandat2027_propositions p
        JOIN public.mandat2027_arbitrages_commission a ON a.proposition_id = p.id
        WHERE p.thematique = v_theme
          AND p.statut = 'active'
          AND COALESCE(a.retenue_top3, false) = false
          AND (
              COALESCE(a.decision, '') <> ''
              OR COALESCE(a.avis_technicien, '') <> ''
              OR COALESCE(a.commentaire_technicien, '') <> ''
              OR COALESCE(a.commentaire_elu, '') <> ''
              OR COALESCE(a.commentaire, '') <> ''
              OR COALESCE(a.est_competence, '') <> ''
              OR COALESCE(a.coherent_financier, '') <> ''
          )
        ORDER BY COALESCE(a.nb_adhesions, 0) DESC, a.updated_at DESC
    ) nr;

    RETURN jsonb_build_object(
        'phase', v_phase,
        'thematique', v_theme,
        'date_commission', v_date,
        'nb_presents', v_presents,
        'items', v_items,
        'non_retenues', v_non_retenues
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.mandat2027_get_plan_mandat_definitif()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_phases jsonb;
    v_items jsonb;
BEGIN
    v_phases := public.mandat2027_get_phases_state();

    SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb)
    INTO v_items
    FROM (
        SELECT
            p.id,
            p.thematique,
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
            COALESCE((
                SELECT COUNT(DISTINCT b.commune)::bigint
                FROM public.mandat2027_paniers_communes b
                WHERE b.proposition_id = p.id
            ), 0) AS communes_count,
            a.rang_commission,
            a.nb_adhesions,
            cs.nb_presents,
            CASE
                WHEN COALESCE(cs.nb_presents, 0) > 0 AND a.nb_adhesions IS NOT NULL
                THEN ROUND((a.nb_adhesions::numeric / cs.nb_presents::numeric) * 100)::integer
                ELSE NULL
            END AS pct_adhesion,
            COALESCE(a.est_competence, '') AS est_competence,
            COALESCE(a.enjeux_servis, '{}'::text[]) AS enjeux_servis,
            COALESCE(a.coherent_financier, '') AS coherent_financier,
            COALESCE(a.avis_technicien, '') AS avis_technicien,
            COALESCE(a.commentaire_technicien, '') AS commentaire_technicien,
            COALESCE(a.decision, '') AS decision,
            COALESCE(a.commentaire_elu, '') AS commentaire_elu,
            COALESCE(a.indicateurs_valides, '') AS indicateurs_valides,
            COALESCE(a.commentaire, '') AS commentaire
        FROM public.mandat2027_propositions p
        JOIN public.mandat2027_arbitrages_commission a ON a.proposition_id = p.id
        LEFT JOIN public.mandat2027_commission_sessions cs ON cs.thematique = p.thematique
        WHERE p.statut = 'active'
          AND a.retenue_top3 = true
          AND public.mandat2027_resolve_phase(p.thematique) = 4
        ORDER BY p.thematique ASC, COALESCE(a.rang_commission, 99) ASC, p.created_at ASC
    ) t;

    RETURN jsonb_build_object(
        'phases_state', v_phases,
        'items', v_items
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.mandat2027_admin_clear_test_data()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_email text := lower(coalesce((select auth.jwt()) ->> 'email', ''));
    v_del_props integer := 0;
    v_themes text[] := ARRAY[
        'eau_assainissement', 'environnement_energie', 'enfance_jeunesse_solidarite',
        'sport_culture', 'mobilite', 'economie', 'tourisme', 'gemapi',
        'batiment_travaux', 'dechets', 'cooperation_mutualisation', 'logement_pvd'
    ];
    v_th text;
BEGIN
    IF v_email <> 'admin@ccmvr.fr' THEN
        RAISE EXCEPTION 'Action réservée exclusivement à admin@ccmvr.fr.';
    END IF;

    DELETE FROM public.mandat2027_arbitrages_commission
    WHERE is_test = true OR proposition_id IN (SELECT id FROM public.mandat2027_propositions WHERE is_test = true);

    DELETE FROM public.mandat2027_commission_sessions WHERE is_test = true;

    DELETE FROM public.mandat2027_paniers_communes
    WHERE is_test = true OR proposition_id IN (SELECT id FROM public.mandat2027_propositions WHERE is_test = true);

    DELETE FROM public.mandat2027_propositions WHERE is_test = true;
    GET DIAGNOSTICS v_del_props = ROW_COUNT;

    FOREACH v_th IN ARRAY v_themes LOOP
        PERFORM public.mandat2027_commission_recompute_top3(v_th);
    END LOOP;

    RETURN jsonb_build_object('deleted_propositions', v_del_props);
END;
$$;

CREATE OR REPLACE FUNCTION public.mandat2027_admin_seed_test_data()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_email text := lower(coalesce((select auth.jwt()) ->> 'email', ''));
    v_communes text[] := ARRAY[
        'Bas-en-Basset', 'Beauzac', 'Boisset', 'La Chapelle-d''Aurec',
        'Les Villettes', 'Malvalette', 'Monistrol-sur-Loire', 'Saint-André-de-Chalencon',
        'Saint-Pal-de-Chalencon', 'Saint-Pal-de-Mons', 'Sainte-Sigolène',
        'Solignac-sous-Roche', 'Tiranges', 'Valprivas'
    ];
    v_themes text[] := ARRAY[
        'eau_assainissement', 'environnement_energie', 'enfance_jeunesse_solidarite',
        'sport_culture', 'mobilite', 'economie', 'tourisme', 'gemapi',
        'batiment_travaux', 'dechets', 'cooperation_mutualisation', 'logement_pvd'
    ];
    v_invests text[] := ARRAY['< 50 k€', '50 à 200 k€', '> 200 k€', 'Je ne sais pas'];
    v_foncts text[] := ARRAY['Aucun', '< 10 k€', '10 à 50 k€', '> 50 k€'];
    v_echs text[] := ARRAY['2026-2028', '2029-2030', '2031-2032'];
    v_publics text[] := ARRAY[
        'Tous les habitants', 'Familles / Enfance / Jeunesse', 'Seniors / Publics fragiles',
        'Communes / Services publics', 'Entreprises / Commerces / Agriculture',
        'Associations / Sport & Culture', 'Visiteurs / Touristes'
    ];
    v_besoins text[] := ARRAY[
        'Créer un nouvel équipement ou service', 'Rénover / moderniser / sécuriser l''existant',
        'Mutualiser des moyens entre communes', 'Transition écologique / énergie / eau',
        'Attractivité économique / emploi / tourisme', 'Mobilité / déplacements / accessibilité',
        'Lien social / solidarité / culture / sport'
    ];
    v_ideas text[];
    v_c text;
    v_th text;
    v_ci integer;
    v_ti integer;
    v_nb_fiches integer;
    v_k integer;
    v_used_rangs integer[];
    v_free_rangs integer[];
    v_r integer;
    v_rang_to_use integer;
    v_idea_idx integer;
    v_titre text;
    v_desc text;
    v_prop_id uuid;
    v_props_created integer := 0;
    v_arbs_created integer := 0;
    v_presents integer;
    v_adh integer;
    v_rank integer;
    v_is_major boolean;
    v_is_medium boolean;
    v_pattern integer;
    v_pct_targets integer[] := ARRAY[89, 78, 67, 56, 44, 33, 22, 17];
BEGIN
    IF v_email <> 'admin@ccmvr.fr' THEN
        RAISE EXCEPTION 'Action réservée exclusivement à admin@ccmvr.fr.';
    END IF;

    PERFORM public.mandat2027_admin_clear_test_data();

    FOR v_ci IN 1..array_length(v_communes, 1) LOOP
        v_c := v_communes[v_ci];
        v_is_major := v_c IN ('Monistrol-sur-Loire', 'Sainte-Sigolène', 'Bas-en-Basset', 'Beauzac', 'Saint-Pal-de-Mons');
        v_is_medium := v_c IN ('Les Villettes', 'La Chapelle-d''Aurec', 'Saint-Pal-de-Chalencon');

        FOR v_ti IN 1..array_length(v_themes, 1) LOOP
            v_th := v_themes[v_ti];

            v_ideas := CASE v_th
                WHEN 'eau_assainissement' THEN ARRAY[
                    'Interconnexion sécurisée des réseaux d''eau potable',
                    'Réhabilitation des conduites fuyardes en zone rurale',
                    'Récupération des eaux pluviales sur bâtiments publics',
                    'Modernisation des stations d''épuration communales',
                    'Protection renforcée des périmètres de captage',
                    'Télégestion et détection rapide des fuites réseau',
                    'Aide à la mise aux normes de l''assainissement non collectif'
                ]
                WHEN 'environnement_energie' THEN ARRAY[
                    'Equipement photovoltaïque des toitures publiques',
                    'Rénovation énergétique globale des écoles et mairies',
                    'Développement de réseaux de chaleur bois-énergie locaux',
                    'Passage intégral en LED et extinction nocturne raisonnée',
                    'Atlas intercommunal de la biodiversité et trames vertes',
                    'Désimperméabilisation et végétalisation des cours d''école',
                    'Guichet unique de rénovation énergétique pour les habitants'
                ]
                WHEN 'enfance_jeunesse_solidarite' THEN ARRAY[
                    'Extension des capacités périscolaires et accueils de loisirs',
                    'Création de places en micro-crèche et relais petite enfance',
                    'Navette jeunesse et pass activités intercommunales',
                    'Permanences France Services itinérantes dans les bourgs',
                    'Habitat inclusif et maintien à domicile des seniors',
                    'Accompagnement numérique et accès aux droits des jeunes',
                    'Création d''aires de jeux inclusives dans les villages'
                ]
                WHEN 'sport_culture' THEN ARRAY[
                    'Pass sport et culture pour les jeunes de la CCMVR',
                    'Mise en réseau informatique des médiathèques du territoire',
                    'Rénovation thermique et sol des gymnases intercommunaux',
                    'Saison culturelle itinérante dans les communes rurales',
                    'Création de pumptracks et city-stades de proximité',
                    'Soutien à l''école de musique intercommunale et harmonies',
                    'Valorisation culturelle du patrimoine castral et estival'
                ]
                WHEN 'mobilite' THEN ARRAY[
                    'Voie verte intercommunale le long de la Loire',
                    'Transport à la demande rural vers les pôles de services',
                    'Liaisons douces sécurisées entre bourgs et collèges',
                    'Aménagement d''aires de covoiturage près de la RN88',
                    'Déploiement de bornes de recharge rapide pour véhicules',
                    'Service intercommunal de location de vélos électriques',
                    'Pôle d''échanges multimodal autour des gares du territoire'
                ]
                WHEN 'economie' THEN ARRAY[
                    'Extension et requalification des zones d''activités artisanales',
                    'Création d''une pépinière d''entreprises et espace coworking',
                    'Soutien aux commerces multiservices et circuits courts',
                    'Préservation du foncier agricole et installation jeunes',
                    'Résorption des dernières zones blanches fibre et 4G',
                    'Forum annuel de l''emploi industriel et de la plasturgie',
                    'Ateliers-relais communaux sur friches artisanales'
                ]
                WHEN 'tourisme' THEN ARRAY[
                    'Valorisation de la Via Fluvia et boucles vélo familiales',
                    'Aménagement des belvédères des Gorges de la Loire',
                    'Signalétique harmonisée des sentiers de randonnée pédestre',
                    'Création d''aires de camping-cars éco-responsables',
                    'Soutien aux hébergements insolites et gîtes de groupe',
                    'Application mobile patrimoine et producteurs locaux',
                    'Développement d''une base nautique durable sur la Loire'
                ]
                WHEN 'gemapi' THEN ARRAY[
                    'Restauration des berges et zones d''expansion des crues',
                    'Entretien préventif des cours d''eau et gestion des embâcles',
                    'Préservation et réouverture des zones humides têtes de bassin',
                    'Système local d''alerte crue sur les affluents rapides',
                    'Rétablissement de la continuité écologique des seuils',
                    'Sensibilisation des riverains au risque inondation',
                    'Requalification écologique des plans d''eau communaux'
                ]
                WHEN 'batiment_travaux' THEN ARRAY[
                    'Groupement de commande voirie et enrobés entre communes',
                    'Mise en accessibilité PMR des équipements publics ruraux',
                    'Audit thermique et schéma directeur du patrimoine bâti',
                    'Création d''un atelier technique intercommunal mutualisé',
                    'Recours aux matériaux biosourcés et bois local en chantier',
                    'Modernisation des réserves et points d''eau incendie DECI',
                    'Création d''îlots de fraîcheur dans les salles polyvalentes'
                ]
                WHEN 'dechets' THEN ARRAY[
                    'Déploiement de composteurs partagés dans les centres-bourgs',
                    'Modernisation et adaptation des horaires de déchèteries',
                    'Création d''une recyclerie-ressourcerie intercommunale',
                    'Plan de lutte et vidéoprotection contre les dépôts sauvages',
                    'Installation de points d''apport volontaire enterrés',
                    'Étude de tarification incitative équitable pour les usagers',
                    'Valorisation des biodéchets des cantines scolaires'
                ]
                WHEN 'cooperation_mutualisation' THEN ARRAY[
                    'Service commun d''instruction urbanisme et marchés publics',
                    'Groupement d''achats énergie, assurances et fournitures',
                    'Partage d''engins de voirie et matériel technique communal',
                    'Mutualisation d''un conseiller numérique et cybersécurité',
                    'Pool de secrétariat de mairie volant pour remplacements',
                    'Cellule mutualisée d''ingénierie et recherche de subventions',
                    'Convention de police pluri-communale sur le secteur'
                ]
                ELSE ARRAY[
                    'OPAH-RU et lutte contre la vacance des logements en bourg',
                    'Réhabilitation de bâtis anciens en locatif social abordable',
                    'Requalification des façades et espaces publics Petites Villes',
                    'Création de logements adaptés seniors près des commerces',
                    'Aide à la rénovation des devantures commerciales',
                    'Bourse foncière pour mobilisation des friches d''habitat',
                    'Offre de logements passerelles pour jeunes actifs et apprentis'
                ]
            END;

            -- Distribution asymétrique (0 à 3 fiches) selon le profil de la commune
            v_pattern := (v_ci * 7 + v_ti * 3) % 10;
            IF v_is_major THEN
                v_nb_fiches := CASE
                    WHEN v_pattern IN (0, 1) THEN 3
                    WHEN v_pattern IN (2, 3, 4, 5) THEN 2
                    WHEN v_pattern IN (6, 7, 8) THEN 1
                    ELSE 0
                END;
            ELSIF v_is_medium THEN
                v_nb_fiches := CASE
                    WHEN v_pattern IN (0) THEN 3
                    WHEN v_pattern IN (1, 2, 3) THEN 2
                    WHEN v_pattern IN (4, 5, 6, 7) THEN 1
                    ELSE 0
                END;
            ELSE
                v_nb_fiches := CASE
                    WHEN v_pattern IN (0) THEN 3
                    WHEN v_pattern IN (1, 2) THEN 2
                    WHEN v_pattern IN (3, 4, 5, 6) THEN 1
                    ELSE 0
                END;
            END IF;

            SELECT COALESCE(array_agg(b.rang), '{}') INTO v_used_rangs
            FROM public.mandat2027_paniers_communes b
            WHERE b.commune = v_c AND b.thematique = v_th;

            v_free_rangs := '{}';
            FOR v_r IN 1..3 LOOP
                IF NOT (v_r = ANY(v_used_rangs)) THEN
                    v_free_rangs := array_append(v_free_rangs, v_r);
                END IF;
            END LOOP;

            v_nb_fiches := LEAST(v_nb_fiches, COALESCE(array_length(v_free_rangs, 1), 0));

            FOR v_k IN 1..v_nb_fiches LOOP
                v_rang_to_use := v_free_rangs[v_k];
                -- Fiche 1 pioche souvent dans les 3 idées convergentes (communes), fiches 2-3 dans les idées spécifiques
                IF v_k = 1 THEN
                    v_idea_idx := ((v_ci + v_ti) % 3) + 1;
                ELSE
                    v_idea_idx := 4 + ((v_ci * 3 + v_ti + v_k) % 4);
                END IF;

                v_titre := v_ideas[v_idea_idx];
                IF v_idea_idx >= 4 THEN
                    v_titre := left(v_titre || ' (' || v_c || ')', 80);
                END IF;

                v_desc := 'Projet proposé par ' || v_c || ' : ' || lower(v_ideas[v_idea_idx]) ||
                    '. Mise en œuvre coordonnée à l''échelle adaptée pour répondre aux besoins identifiés sur le mandat 2026-2032.';

                INSERT INTO public.mandat2027_propositions (
                    commune, thematique, elu_id, auteur_nom, intitule, description,
                    besoin_publics, portee_communes, communes_concernees,
                    cout_investissement, cout_fonctionnement, financements,
                    acteurs_associer, acteurs_autres, echeance, indicateurs,
                    statut, origine_phase, is_test
                )
                VALUES (
                    v_c, v_th, NULL,
                    CASE WHEN v_k = 1 THEN 'Bureau municipal (test)' ELSE 'Commission communale (test)' END,
                    left(v_titre, 80),
                    v_desc,
                    'Public : ' || v_publics[((v_ci + v_k) % array_length(v_publics, 1)) + 1] || ' | Besoin : ' || v_besoins[((v_ti + v_k) % array_length(v_besoins, 1)) + 1],
                    CASE WHEN v_idea_idx <= 2 THEN 'toutes_communes' WHEN v_idea_idx = 3 THEN 'plusieurs_communes' ELSE 'notre_commune' END,
                    ARRAY[v_c],
                    v_invests[((v_ci + v_ti + v_k) % 4) + 1],
                    v_foncts[((v_ci + v_k) % 4) + 1],
                    'DETR (État), Département 43, Région AuRA',
                    ARRAY['Communes', 'Habitants'],
                    '',
                    v_echs[((v_ci + v_ti + v_k) % 3) + 1],
                    'Nombre de bénéficiaires et réalisations effectives',
                    'active', 1, true
                )
                RETURNING id INTO v_prop_id;

                INSERT INTO public.mandat2027_paniers_communes (
                    commune, thematique, proposition_id, rang, valide_par, updated_at, is_test
                )
                VALUES (v_c, v_th, v_prop_id, v_rang_to_use, 'Instance municipale (test)', now(), true);

                v_props_created := v_props_created + 1;
            END LOOP;
        END LOOP;
    END LOOP;

    -- Pré-remplissage des séances et adhésions pour 10 thèmes (tourisme & dechets laissés vierges pour tester l'Étape 2 à froid)
    FOR v_ti IN 1..array_length(v_themes, 1) LOOP
        v_th := v_themes[v_ti];
        IF v_th IN ('mobilite', 'tourisme', 'dechets') THEN
            CONTINUE;
        END IF;

        v_presents := 16 + (v_ti % 8);

        INSERT INTO public.mandat2027_commission_sessions (thematique, date_commission, nb_presents, updated_at, is_test)
        VALUES (v_th, CURRENT_DATE - (12 - v_ti), v_presents, now(), true)
        ON CONFLICT (thematique) DO NOTHING;

        SELECT COALESCE(cs.nb_presents, v_presents) INTO v_presents
        FROM public.mandat2027_commission_sessions cs
        WHERE cs.thematique = v_th;

        v_rank := 0;
        FOR v_prop_id IN
            SELECT p.id
            FROM public.mandat2027_propositions p
            WHERE p.thematique = v_th AND p.is_test = true AND p.statut = 'active'
            ORDER BY p.created_at ASC
        LOOP
            v_rank := v_rank + 1;
            IF v_rank <= array_length(v_pct_targets, 1) THEN
                v_adh := GREATEST(1, LEAST(v_presents, ROUND((v_presents::numeric * v_pct_targets[v_rank]::numeric) / 100.0)::integer));
            ELSE
                v_adh := GREATEST(0, (v_rank + v_ti) % LEAST(4, v_presents));
            END IF;

            INSERT INTO public.mandat2027_arbitrages_commission (
                proposition_id, thematique, nb_adhesions,
                est_competence, coherent_financier,
                avis_technicien, commentaire_technicien,
                decision, commentaire_elu,
                indicateurs_valides, commentaire, updated_at, is_test
            )
            VALUES (
                v_prop_id, v_th, v_adh,
                CASE WHEN v_rank <= 4 THEN 'Oui' WHEN v_rank = 5 THEN 'À vérifier' ELSE '' END,
                CASE WHEN v_rank IN (1, 2) THEN 'Oui' WHEN v_rank = 3 THEN 'À redimensionner' WHEN v_rank = 4 THEN 'Non' ELSE '' END,
                CASE
                    WHEN v_rank IN (1, 2) THEN 'Favorable'
                    WHEN v_rank = 3 THEN 'Favorable sous réserve'
                    WHEN v_rank = 4 THEN 'Défavorable'
                    ELSE ''
                END,
                CASE
                    WHEN v_rank IN (1, 2) THEN 'Faisable techniquement dans les enveloppes PPI estimées avec les services CCMVR.'
                    WHEN v_rank = 3 THEN 'Coût de fonctionnement à lisser sur plusieurs exercices ; phasage recommandé.'
                    WHEN v_rank = 4 THEN 'Hors capacité financière actuelle sans cofinancement externe majeur.'
                    ELSE ''
                END,
                CASE
                    WHEN v_rank IN (1, 2) THEN 'Retenue'
                    WHEN v_rank = 3 THEN 'Retenue'
                    WHEN v_rank = 4 THEN 'Non retenue'
                    ELSE ''
                END,
                CASE
                    WHEN v_rank IN (1, 2) THEN 'Priorité politique confirmée par les élus pour le mandat 2026-2032.'
                    WHEN v_rank = 3 THEN 'Action maintenue par choix politique malgré la réserve technique, avec phasage budgétaire.'
                    WHEN v_rank = 4 THEN 'Action reportée hors plan de mandat au vu de l''analyse financière.'
                    ELSE ''
                END,
                CASE WHEN v_rank <= 3 THEN 'Indicateur de suivi validé en partenariat techniciens/élus' ELSE '' END,
                CASE WHEN v_rank <= 3 THEN 'Validation conjointe techniciens / élus.' ELSE '' END,
                now(), true
            );
            v_arbs_created := v_arbs_created + 1;
        END LOOP;

        PERFORM public.mandat2027_commission_recompute_top3(v_th);
    END LOOP;

    RETURN jsonb_build_object(
        'propositions_created', v_props_created,
        'arbitrages_created', v_arbs_created
    );
END;
$$;

-- ============================================================================
-- 8. Évolutions v5.2 : Départage ex-æquo Top 3 en Étape 2 & Mobilité vierge en test
-- ============================================================================

ALTER TABLE public.mandat2027_commission_sessions
    ADD COLUMN IF NOT EXISTS top3_tie_resolved boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION public.mandat2027_get_commission_session_v2(
    p_thematique text,
    p_code text
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_theme text := trim(coalesce(p_thematique, ''));
    v_phase integer;
    v_date date;
    v_presents integer;
    v_tie_resolved boolean := false;
    v_items jsonb;
BEGIN
    IF NOT public.mandat2027_verify_commission_global_code(p_code) THEN
        RAISE EXCEPTION 'Mot de passe des commissions EPCI invalide.';
    END IF;

    v_phase := public.mandat2027_resolve_phase(v_theme);
    IF v_phase <> 2 THEN
        RAISE EXCEPTION 'La séance de commission EPCI (Étape 2) n''est pas ouverte pour cette thématique.';
    END IF;

    SELECT cs.date_commission, cs.nb_presents, COALESCE(cs.top3_tie_resolved, false)
    INTO v_date, v_presents, v_tie_resolved
    FROM public.mandat2027_commission_sessions cs
    WHERE cs.thematique = v_theme;

    SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb)
    INTO v_items
    FROM (
        SELECT
            p.id,
            p.commune,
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
            p.origine_phase,
            p.created_at,
            COALESCE((
                SELECT COUNT(DISTINCT b.commune)::bigint
                FROM public.mandat2027_paniers_communes b
                WHERE b.proposition_id = p.id
            ), 0) AS communes_count,
            COALESCE((
                SELECT array_agg(DISTINCT b.commune ORDER BY b.commune ASC)
                FROM public.mandat2027_paniers_communes b
                WHERE b.proposition_id = p.id
            ), '{}'::text[]) AS communes_list,
            a.nb_adhesions,
            CASE
                WHEN COALESCE(v_presents, 0) > 0 AND a.nb_adhesions IS NOT NULL
                THEN ROUND((a.nb_adhesions::numeric / v_presents::numeric) * 100)::integer
                ELSE NULL
            END AS pct_adhesion,
            COALESCE(a.retenue_top3, false) AS retenue_top3,
            a.rang_commission
        FROM public.mandat2027_propositions p
        LEFT JOIN public.mandat2027_arbitrages_commission a ON a.proposition_id = p.id
        WHERE p.thematique = v_theme
          AND p.statut = 'active'
          AND (
              EXISTS (SELECT 1 FROM public.mandat2027_paniers_communes b WHERE b.proposition_id = p.id)
              OR p.origine_phase IN (1, 2)
          )
        ORDER BY COALESCE(a.nb_adhesions, -1) DESC, COALESCE(a.rang_commission, 99) ASC, communes_count DESC, p.created_at ASC
    ) t;

    RETURN jsonb_build_object(
        'phase', v_phase,
        'thematique', v_theme,
        'date_commission', v_date,
        'nb_presents', v_presents,
        'top3_tie_resolved', COALESCE(v_tie_resolved, false),
        'items', v_items
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.mandat2027_commission_set_adhesion(
    p_thematique text,
    p_code text,
    p_proposition_id uuid,
    p_nb_adhesions integer
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_theme text := trim(coalesce(p_thematique, ''));
    v_date date;
    v_presents integer;
BEGIN
    IF NOT public.mandat2027_verify_commission_global_code(p_code) THEN
        RAISE EXCEPTION 'Mot de passe des commissions EPCI invalide.';
    END IF;
    IF public.mandat2027_resolve_phase(v_theme) <> 2 THEN
        RAISE EXCEPTION 'La séance de commission EPCI (Étape 2) n''est pas ouverte pour cette thématique.';
    END IF;

    SELECT cs.date_commission, cs.nb_presents
    INTO v_date, v_presents
    FROM public.mandat2027_commission_sessions cs
    WHERE cs.thematique = v_theme;

    IF v_date IS NULL OR COALESCE(v_presents, 0) < 1 THEN
        RAISE EXCEPTION 'Veuillez d''abord renseigner la date de la commission et le nombre de personnes présentes.';
    END IF;

    IF p_nb_adhesions IS NOT NULL AND (p_nb_adhesions < 0 OR p_nb_adhesions > v_presents) THEN
        RAISE EXCEPTION 'Le nombre d''adhésions (%) doit être compris entre 0 et le nombre de présents (%).', p_nb_adhesions, v_presents;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM public.mandat2027_propositions p
        WHERE p.id = p_proposition_id AND p.thematique = v_theme AND p.statut = 'active'
    ) THEN
        RAISE EXCEPTION 'Fiche action introuvable pour cette commission.';
    END IF;

    INSERT INTO public.mandat2027_arbitrages_commission (
        proposition_id, thematique, nb_adhesions, updated_at
    )
    VALUES (p_proposition_id, v_theme, p_nb_adhesions, now())
    ON CONFLICT (proposition_id) DO UPDATE
    SET nb_adhesions = EXCLUDED.nb_adhesions,
        updated_at = now();

    UPDATE public.mandat2027_commission_sessions
    SET top3_tie_resolved = false,
        updated_at = now()
    WHERE thematique = v_theme;

    PERFORM public.mandat2027_commission_recompute_top3(v_theme);

    RETURN jsonb_build_object(
        'proposition_id', p_proposition_id,
        'nb_adhesions', p_nb_adhesions,
        'nb_presents', v_presents
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.mandat2027_commission_choose_top3(
    p_thematique text,
    p_code text,
    p_chosen_ids uuid[]
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_theme text := trim(coalesce(p_thematique, ''));
    v_ids uuid[] := COALESCE(p_chosen_ids, '{}');
    v_pid uuid;
    v_idx integer := 0;
    v_seen uuid[] := '{}';
BEGIN
    IF NOT public.mandat2027_verify_commission_global_code(p_code) THEN
        RAISE EXCEPTION 'Mot de passe des commissions EPCI invalide.';
    END IF;
    IF public.mandat2027_resolve_phase(v_theme) <> 2 THEN
        RAISE EXCEPTION 'La séance de commission EPCI (Étape 2) n''est pas ouverte pour cette thématique.';
    END IF;
    IF cardinality(v_ids) < 1 OR cardinality(v_ids) > 3 THEN
        RAISE EXCEPTION 'Vous devez sélectionner entre 1 et 3 actions pour le Top 3.';
    END IF;

    FOREACH v_pid IN ARRAY v_ids LOOP
        IF v_pid = ANY(v_seen) THEN
            RAISE EXCEPTION 'Une même action ne peut pas être sélectionnée deux fois.';
        END IF;
        IF NOT EXISTS (
            SELECT 1
            FROM public.mandat2027_propositions p
            JOIN public.mandat2027_arbitrages_commission a ON a.proposition_id = p.id
            WHERE p.id = v_pid
              AND p.thematique = v_theme
              AND p.statut = 'active'
              AND COALESCE(a.nb_adhesions, 0) > 0
        ) THEN
            RAISE EXCEPTION 'Action invalide ou sans adhésion pour cette thématique.';
        END IF;
        v_seen := array_append(v_seen, v_pid);
    END LOOP;

    UPDATE public.mandat2027_arbitrages_commission
    SET retenue_top3 = false,
        rang_commission = NULL,
        updated_at = now()
    WHERE thematique = v_theme;

    FOREACH v_pid IN ARRAY v_ids LOOP
        v_idx := v_idx + 1;
        UPDATE public.mandat2027_arbitrages_commission
        SET retenue_top3 = true,
            rang_commission = v_idx,
            updated_at = now()
        WHERE proposition_id = v_pid AND thematique = v_theme;
    END LOOP;

    UPDATE public.mandat2027_commission_sessions
    SET top3_tie_resolved = true,
        updated_at = now()
    WHERE thematique = v_theme;

    RETURN jsonb_build_object(
        'thematique', v_theme,
        'chosen_count', v_idx,
        'top3_tie_resolved', true
    );
END;
$$;
GRANT EXECUTE ON FUNCTION public.mandat2027_commission_choose_top3(text, text, uuid[]) TO anon, authenticated;
