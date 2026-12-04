import React, { createContext, useContext } from 'react';
import {
  DeveloperConfig,
  FeatureAccessStatus,
  FeatureState,
  RedeemedLicense,
} from '../types/cashback';
import { FEATURE_BY_ID } from '../data/featureRegistry';
import { checkFeatureAccess, getEffectiveFeatureState, isLicenseValidForConfig } from '../utils/storage';

interface FeatureGateContextValue {
  developerConfig: DeveloperConfig;
  activeLicense: RedeemedLicense | null;
  isLicenseValid: boolean;
  isDeveloperLoggedIn: boolean;
  developerBypassLocks: boolean;
  getFeatureState: (featureId: string) => FeatureState;
  getAccess: (featureId: string) => FeatureAccessStatus;
  isVisible: (featureId: string) => boolean;
  isAllowed: (featureId: string) => boolean;
  isPremiumLocked: (featureId: string) => boolean;
  guardFeature: (featureId: string, onAllowed?: () => void) => boolean;
  openPremiumModal: (featureId?: string) => void;
}

const FeatureGateContext = createContext<FeatureGateContextValue | null>(null);

interface FeatureGateProviderProps {
  developerConfig: DeveloperConfig;
  activeLicense: RedeemedLicense | null;
  isDeveloperLoggedIn: boolean;
  developerBypassLocks: boolean;
  onOpenPremiumModal: (featureId?: string) => void;
  onShowDisabledNotice: (featureName: string) => void;
  children: React.ReactNode;
}

export const FeatureGateProvider: React.FC<FeatureGateProviderProps> = ({
  developerConfig,
  activeLicense,
  isDeveloperLoggedIn,
  developerBypassLocks,
  onOpenPremiumModal,
  onShowDisabledNotice,
  children,
}) => {
  const bypass = isDeveloperLoggedIn && developerBypassLocks;
  const isLicenseValid = isLicenseValidForConfig(activeLicense, developerConfig);

  const getFeatureState = (featureId: string): FeatureState =>
    getEffectiveFeatureState(featureId, developerConfig);

  const getAccess = (featureId: string): FeatureAccessStatus =>
    checkFeatureAccess(featureId, developerConfig, activeLicense, bypass);

  const isVisible = (featureId: string): boolean => getAccess(featureId) !== 'disabled';

  const isAllowed = (featureId: string): boolean => getAccess(featureId) === 'allowed';

  const isPremiumLocked = (featureId: string): boolean => getAccess(featureId) === 'locked_premium';

  const guardFeature = (featureId: string, onAllowed?: () => void): boolean => {
    const access = getAccess(featureId);
    if (access === 'allowed') {
      if (onAllowed) onAllowed();
      return true;
    }
    if (access === 'disabled') {
      const featureName = FEATURE_BY_ID[featureId]?.name || 'Fitur ini';
      onShowDisabledNotice(featureName);
      return false;
    }
    onOpenPremiumModal(featureId);
    return false;
  };

  return (
    <FeatureGateContext.Provider
      value={{
        developerConfig,
        activeLicense: isLicenseValid ? activeLicense : null,
        isLicenseValid,
        isDeveloperLoggedIn,
        developerBypassLocks,
        getFeatureState,
        getAccess,
        isVisible,
        isAllowed,
        isPremiumLocked,
        guardFeature,
        openPremiumModal: onOpenPremiumModal,
      }}
    >
      {children}
    </FeatureGateContext.Provider>
  );
};

export function useFeatureGate(): FeatureGateContextValue {
  const ctx = useContext(FeatureGateContext);
  if (!ctx) {
    throw new Error('useFeatureGate must be used within a FeatureGateProvider');
  }
  return ctx;
}
