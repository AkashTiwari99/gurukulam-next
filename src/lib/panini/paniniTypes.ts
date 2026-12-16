export interface SutraPrayogaItem {
  readonly word: string;
  readonly text: string;
  readonly loc: string;
  readonly ref?: string;
}

export interface SutraKnowledgeEntry {
  readonly sutra_id: string;
  readonly composite_id: string;
  readonly rule_key: string;
  readonly sutra_nfc: string;
  readonly kaumudi_nfc: string;
  readonly english_arth: string;
  readonly prayogas: ReadonlyArray<SutraPrayogaItem>;
}

export interface EnrichedSutraKnowledge extends SutraKnowledgeEntry {
  readonly kashika_nfc: string | null;
}

export interface PaniniKnowledgeCoreStats {
  readonly shabda_entries: number;
  readonly dhatu_entries: number;
  readonly pragrhya_dual_count: number;
  readonly singular_iu_non_pragrhya_count: number;
  readonly ktva_base_count: number;
  readonly lyap_count?: number;
  readonly subanta_stem_count: number;
  readonly sutra_knowledge_count: number;
}

export interface PaniniKnowledgeCoreArtifact {
  readonly schema_version: string;
  readonly generated_at: string;
  readonly stats: PaniniKnowledgeCoreStats;
  readonly pragrhya_duals: ReadonlyArray<string>;
  readonly singular_iu_non_pragrhya: ReadonlyArray<string>;
  readonly ktva_base_forms: ReadonlyArray<string>;
  readonly lyap_forms?: ReadonlyArray<string>;
  readonly subanta_stems: ReadonlyArray<string> | string;
  readonly sutra_knowledge: Readonly<Record<string, SutraKnowledgeEntry>>;
}

export interface MaheshvaraSutraRecord {
  readonly id: string;
  readonly sutra: string;
  readonly kashika: string;
  readonly vyakhya: string;
}

export interface ShikshaRuleRecord {
  readonly id: string;
  readonly text: string;
  readonly pc?: string;
  readonly anvaya?: string;
  readonly artha: string;
  readonly tatparya?: string;
}

export interface VriddhaPathaRuleRecord {
  readonly a: number;
  readonly n: number;
  readonly text: string;
}

export interface StudioReferenceArtifact {
  readonly schema_version: string;
  readonly generated_at: string;
  readonly kashika_notes: Readonly<Record<string, string>>;
  readonly maheshvara_sutras: ReadonlyArray<MaheshvaraSutraRecord>;
  readonly shiksha_rules: ReadonlyArray<ShikshaRuleRecord>;
  readonly vriddha_patha?: ReadonlyArray<VriddhaPathaRuleRecord>;
}

export interface PadantaBucketArtifact {
  readonly tritiya: ReadonlyArray<string>;
  readonly chaturthi: ReadonlyArray<string>;
  readonly padanta: ReadonlyArray<string>;
}

export interface PaniniKnowledgeExtendedArtifact {
  readonly schema_version: string;
  readonly generated_at: string;
  readonly tritiya_forms: ReadonlyArray<string>;
  readonly chaturthi_forms: ReadonlyArray<string>;
  readonly padanta_forms: ReadonlyArray<string>;
  readonly kashika_notes: Readonly<Record<string, string>>;
  readonly maheshvara_sutras: ReadonlyArray<MaheshvaraSutraRecord>;
  readonly shiksha_rules: ReadonlyArray<ShikshaRuleRecord>;
  readonly vriddha_patha?: ReadonlyArray<VriddhaPathaRuleRecord>;
}

export type PragrhyaStatus =
  | 'DUAL_PRAGRHYA'
  | 'SINGULAR_IU_NON_PRAGRHYA'
  | 'UNKNOWN';

export type KtvaLyapResult =
  | 'VALID_UNPREFIXED_KTVA'
  | 'VALID_NAN_KTVA'
  | 'PREFIXED_KTVA_DEFECT'
  | 'NOMINAL_OR_UNKNOWN';

export interface VibhaktiSupport {
  readonly isTritiya: boolean;
  readonly isChaturthi: boolean;
  readonly isExclusiveWrongCase: boolean;
}
