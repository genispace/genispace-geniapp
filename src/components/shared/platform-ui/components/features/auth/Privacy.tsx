import { LegalDocument, type LegalDocumentProps } from './LegalDocument';

export type PrivacyProps = LegalDocumentProps;

export function Privacy(props: PrivacyProps) {
  return <LegalDocument {...props} kind="privacy" />;
}
