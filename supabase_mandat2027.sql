-- ============================================================================
-- CCMVR · Plan-guide du mandat 2026-2032 — Enquête auprès des communes (v2)
-- Méthode consolidée en 3 étapes :
--   Étape 1 : Boîte à idées individuelle (aveugle par défaut + aperçu anti-doublon)
--   Étape 2 : Consolidation en assemblée communale (catalogue territorial neutre, panier de 3)
--   Étape 3 : Arbitrage en commission EPCI (vote smartphone + mode vidéoprojecteur + grille slide 35)
--
-- Script 100 % ADDITIF et NON-DESTRUCTIF :
-- Aucun DROP, aucun TRUNCATE, aucune altération des tables SONDAGE_* existantes.
-- Compatible que la v1 ait déjà été exécutée ou non.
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
    ('Bas-en-Basset', 'BAS-2027'),
    ('Beauzac', 'BEAUZAC-2027'),
    ('Boisset', 'BOISSET-2027'),
    ('La Chapelle-d''Aurec', 'CHAPELLE-2027'),
    ('Les Villettes', 'VILLETTES-2027'),
    ('Malvalette', 'MALVALETTE-2027'),
    ('Monistrol-sur-Loire', 'MONISTROL-2027'),
    ('Saint-André-de-Chalencon', 'STANDRE-2027'),
    ('Saint-Pal-de-Chalencon', 'STPALCH-2027'),
    ('Saint-Pal-de-Mons', 'STPALMONS-2027'),
    ('Sainte-Sigolène', 'SIGOLENE-2027'),
    ('Solignac-sous-Roche', 'SOLIGNAC-2027'),
    ('Tiranges', 'TIRANGES-2027'),
    ('Valprivas', 'VALPRIVAS-2027')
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
                'USING (lower(coalesce(auth.jwt() ->> ''email'', '''')) IN (''admin2@ccmvr.fr'', ''admin@ccmvr.fr'')) ' ||
                'WITH CHECK (lower(coalesce(auth.jwt() ->> ''email'', '''')) IN (''admin2@ccmvr.fr'', ''admin@ccmvr.fr''))',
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
        'live_open', COALESCE(v_cfg.commission_live_open, false) AND v_cfg.commission_live_theme = v_theme,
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
