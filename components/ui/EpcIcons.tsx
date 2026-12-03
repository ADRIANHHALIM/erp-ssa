import React from 'react';

export interface EpcIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number;
}

const DEFAULT_SIZE = 20;

export function EpcCommandIcon({ size = DEFAULT_SIZE, className = '', ...props }: EpcIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.85}
      strokeLinecap="square"
      strokeLinejoin="miter"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <rect x="3" y="3" width="8" height="8" fill="currentColor" fillOpacity="0.16" />
      <rect x="13" y="3" width="8" height="5" />
      <rect x="13" y="10" width="8" height="11" fill="currentColor" fillOpacity="0.16" />
      <rect x="3" y="13" width="8" height="8" />
      <path d="M5 7h4M15 14h4M15 17h3" />
    </svg>
  );
}

export function EpcSteelFrameIcon({ size = DEFAULT_SIZE, className = '', ...props }: EpcIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.85}
      strokeLinecap="square"
      strokeLinejoin="miter"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <path d="M3 20h18" />
      <path d="M5 20V8l7-4 7 4v12" fill="currentColor" fillOpacity="0.16" />
      <path d="M5 8h14M12 4v16M5 14l7-6 7 6" />
      <path d="M9 20v-4h6v4" />
    </svg>
  );
}

export function EpcBoqDraftingIcon({ size = DEFAULT_SIZE, className = '', ...props }: EpcIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.85}
      strokeLinecap="square"
      strokeLinejoin="miter"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <rect x="7" y="3" width="13" height="15" fill="currentColor" fillOpacity="0.16" />
      <path d="M10 7h7M10 11h7M10 15h4" />
      <path d="M4 6v15h15" />
      <path d="M4 10h1.5M4 14h1.5M4 18h1.5M8 21v-1.5M12 21v-1.5M16 21v-1.5" />
    </svg>
  );
}

export function EpcCraneHookIcon({ size = DEFAULT_SIZE, className = '', ...props }: EpcIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.85}
      strokeLinecap="square"
      strokeLinejoin="miter"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <path d="M3 5h18" />
      <rect x="8" y="3" width="8" height="4" fill="currentColor" fillOpacity="0.16" />
      <path d="M10 7v4M14 7v4" />
      <rect x="9" y="11" width="6" height="3" fill="currentColor" fillOpacity="0.16" />
      <path d="M12 14v2.5c0 1.4 2.5 1.8 2.5 3.3A2.5 2.5 0 0 1 9.8 20" />
    </svg>
  );
}

export function EpcFabricationPlantIcon({
  size = DEFAULT_SIZE,
  className = '',
  ...props
}: EpcIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.85}
      strokeLinecap="square"
      strokeLinejoin="miter"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <path d="M3 20V9l6 3V9l6 3V9l6 3v8H3z" fill="currentColor" fillOpacity="0.16" />
      <path d="M6 20v-4h3v4M12 20v-4h3v4" />
      <path d="M17 9V4h3v5" />
    </svg>
  );
}

export function EpcSiteGateIcon({ size = DEFAULT_SIZE, className = '', ...props }: EpcIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.85}
      strokeLinecap="square"
      strokeLinejoin="miter"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <circle cx="12" cy="12" r="8" fill="currentColor" fillOpacity="0.16" />
      <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
      <path d="M8.5 13a3.5 3.5 0 0 1 7 0h-7z" />
      <path d="M7.5 13.5h9M12 9.5v2" />
    </svg>
  );
}

export function EpcHardHatIcon({ size = DEFAULT_SIZE, className = '', ...props }: EpcIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.85}
      strokeLinecap="square"
      strokeLinejoin="miter"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <path d="M4 15a8 8 0 0 1 16 0H4z" fill="currentColor" fillOpacity="0.16" />
      <path d="M2 15h20v2H2z" />
      <path d="M10 7.2V5h4v2.2M8 10.5l-1.5 4.5M16 10.5l1.5 4.5" />
    </svg>
  );
}

export function EpcPayslipVaultIcon({
  size = DEFAULT_SIZE,
  className = '',
  ...props
}: EpcIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.85}
      strokeLinecap="square"
      strokeLinejoin="miter"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <path d="M4 4h11v16H4z" fill="currentColor" fillOpacity="0.16" />
      <path d="M7 8h5M7 12h4M7 16h3" />
      <rect x="13" y="13" width="8" height="7" fill="currentColor" fillOpacity="0.16" />
      <path d="M15 13v-2a2 2 0 0 1 4 0v2" />
      <circle cx="17" cy="16.5" r="0.8" fill="currentColor" />
    </svg>
  );
}

export function EpcRelayAuditIcon({ size = DEFAULT_SIZE, className = '', ...props }: EpcIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.85}
      strokeLinecap="square"
      strokeLinejoin="miter"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <rect x="3" y="4" width="6" height="6" fill="currentColor" fillOpacity="0.16" />
      <rect x="15" y="4" width="6" height="6" />
      <path d="M9 7h6M6 10v5h5" />
      <path d="M13 16l2.5 2.5L21 13" />
      <rect x="11" y="12" width="10" height="8" fill="currentColor" fillOpacity="0.16" />
    </svg>
  );
}

export function EpcSitePinIcon({ size = DEFAULT_SIZE, className = '', ...props }: EpcIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.85}
      strokeLinecap="square"
      strokeLinejoin="miter"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <path d="M12 3l6 6-6 11L6 9l6-6z" fill="currentColor" fillOpacity="0.16" />
      <circle cx="12" cy="9.5" r="2" />
      <path d="M4 21h16" />
    </svg>
  );
}

export function EpcBeaconBellIcon({ size = DEFAULT_SIZE, className = '', ...props }: EpcIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.85}
      strokeLinecap="square"
      strokeLinejoin="miter"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <path d="M6 16v-5a6 6 0 0 1 12 0v5l2 2H4l2-2z" fill="currentColor" fillOpacity="0.16" />
      <path d="M12 3v2M10 18a2 2 0 0 0 4 0" />
    </svg>
  );
}

export function EpcSignOutIcon({ size = DEFAULT_SIZE, className = '', ...props }: EpcIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.85}
      strokeLinecap="square"
      strokeLinejoin="miter"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <path d="M10 4H4v16h6" />
      <path d="M9 12h11M16 8l4 4-4 4" />
    </svg>
  );
}

export function EpcChevronLeftIcon({
  size = DEFAULT_SIZE,
  className = '',
  ...props
}: EpcIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.1}
      strokeLinecap="square"
      strokeLinejoin="miter"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <path d="M14.5 6.5L9 12l5.5 5.5" />
    </svg>
  );
}

export function EpcChevronRightIcon({
  size = DEFAULT_SIZE,
  className = '',
  ...props
}: EpcIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.1}
      strokeLinecap="square"
      strokeLinejoin="miter"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <path d="M9.5 6.5L15 12l-5.5 5.5" />
    </svg>
  );
}

export function EpcAttendanceRosterIcon({
  size = DEFAULT_SIZE,
  className = '',
  ...props
}: EpcIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.85}
      strokeLinecap="square"
      strokeLinejoin="miter"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <rect x="4" y="4" width="16" height="17" fill="currentColor" fillOpacity="0.16" />
      <path d="M9 2v4M15 2v4" />
      <path d="M8 10l1.5 1.5L12 9M14 10.5h3M8 15l1.5 1.5L12 14M14 15.5h3" />
    </svg>
  );
}

export function EpcFinanceLedgerIcon({
  size = DEFAULT_SIZE,
  className = '',
  ...props
}: EpcIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.85}
      strokeLinecap="square"
      strokeLinejoin="miter"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <rect x="3" y="4" width="18" height="16" fill="currentColor" fillOpacity="0.16" />
      <path d="M3 9h18M8 14h4M8 17h6M16 14h2" />
    </svg>
  );
}

export type EpcNavIconKey =
  | 'EpcCommandIcon'
  | 'EpcSteelFrameIcon'
  | 'EpcBoqDraftingIcon'
  | 'EpcCraneHookIcon'
  | 'EpcFabricationPlantIcon'
  | 'EpcAttendanceRosterIcon'
  | 'EpcSiteGateIcon'
  | 'EpcHardHatIcon'
  | 'EpcPayslipVaultIcon'
  | 'EpcFinanceLedgerIcon'
  | 'EpcRelayAuditIcon';

export const EPC_NAV_ICON_MAP: Record<EpcNavIconKey, React.ComponentType<EpcIconProps>> = {
  EpcCommandIcon,
  EpcSteelFrameIcon,
  EpcBoqDraftingIcon,
  EpcCraneHookIcon,
  EpcFabricationPlantIcon,
  EpcAttendanceRosterIcon,
  EpcSiteGateIcon,
  EpcHardHatIcon,
  EpcPayslipVaultIcon,
  EpcFinanceLedgerIcon,
  EpcRelayAuditIcon,
};
