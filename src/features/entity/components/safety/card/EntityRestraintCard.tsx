import React from 'react';
import DefaultSafetyCard from '@/components/ui/safety/DefaultSafetyCard';
import { FISCAL_YEAR } from '@/utils/environment';
import { useAppSelector } from '@/store/hooks';
import { selectStateRestraintData, selectStateEnrollmentData } from '@/store/slices/safetySlice';
import { EntityKind, useCurrentEntity } from '@/features/entity/entity';
import { SAFETY, IdFallback, safetyParams } from '@/features/entity/bindings/safety';
import { restraintCard } from '@/features/entity/safetyCards';
import { useSafetyCard } from '@/features/entity/components/safety/card/useSafetyCard';
import SafetyCardLines from '@/features/entity/components/safety/card/SafetyCardLines';

const ID_FALLBACK: Record<EntityKind, IdFallback> = { school: 'zero', district: 'none' };

const EntityRestraintCard: React.FC<{ kind: EntityKind }> = ({ kind }) => {
  const { isSelected, handleClick } = useSafetyCard(kind, 'restraint');

  const entity = useCurrentEntity(kind);
  const entityParams = safetyParams(entity, ID_FALLBACK[kind]);

  const entityRestraintData = useAppSelector(state => SAFETY[kind].data.restraint(state, entityParams));
  const stateRestraintData = useAppSelector(state => selectStateRestraintData(state, {}));
  const entityEnrollmentData = useAppSelector(state => SAFETY[kind].data.enrollment(state, entityParams));
  const stateEnrollmentData = useAppSelector(state => selectStateEnrollmentData(state, {}));

  const card = restraintCard(
    { restraint: entityRestraintData, enrollment: entityEnrollmentData },
    { restraint: stateRestraintData, enrollment: stateEnrollmentData },
    parseInt(FISCAL_YEAR),
  );

  return (
    <DefaultSafetyCard
      onClick={handleClick}
      isSelected={isSelected}
      title="Restraints and Seclusions"
      shortTitle="Restraint"
    >
      <SafetyCardLines card={card} />
    </DefaultSafetyCard>
  );
};

export default EntityRestraintCard;
