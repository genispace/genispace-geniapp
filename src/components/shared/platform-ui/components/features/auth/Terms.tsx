import { LegalDocument, type LegalDocumentProps } from './LegalDocument';

export type TermsProps = LegalDocumentProps;

export function Terms(props: TermsProps) {
  return <LegalDocument {...props} kind="terms" />;
}
