import React from 'react';
import DefaultSafetyCard from '@/components/ui/safety/DefaultSafetyCard';
import { FISCAL_YEAR } from '@/utils/environment';
import { useAppSelector } from '@/store/hooks';
import { selectStateBullyingData, selectStateEnrollmentData } from '@/store/slices/safetySlice';
import { EntityKind, useCurrentEntity } from '@/features/entity/entity';
import { SAFETY, IdFallback, safetyParams } from '@/features/entity/bindings/safety';
import { bullyingCard } from '@/features/entity/safetyCards';
import { useSafetyCard } from '@/features/entity/components/safety/card/useSafetyCard';
import SafetyCardLines from '@/features/entity/components/safety/card/SafetyCardLines';

const ID_FALLBACK: Record<EntityKind, IdFallback> = { school: 'zero', district: 'none' };

const EntityBullyCard: React.FC<{ kind: EntityKind }> = ({ kind }) => {
  const { isSelected, handleClick } = useSafetyCard(kind, 'bullying');

  const entity = useCurrentEntity(kind);
  const entityParams = safetyParams(entity, ID_FALLBACK[kind]);

  const entityBullyingData = useAppSelector(state => SAFETY[kind].data.bullying(state, entityParams));
  const stateBullyingData = useAppSelector(state => selectStateBullyingData(state, {}));
  const entityEnrollmentData = useAppSelector(state => SAFETY[kind].data.enrollment(state, entityParams));
  const stateEnrollmentData = useAppSelector(state => selectStateEnrollmentData(state, {}));

  const card = bullyingCard(
    { bullying: entityBullyingData, enrollment: entityEnrollmentData },
    { bullying: stateBullyingData, enrollment: stateEnrollmentData },
    parseInt(FISCAL_YEAR),
  );

  return (
    <DefaultSafetyCard
      onClick={handleClick}
      isSelected={isSelected}
      title="Bullying"
      shortTitle="Bully"
    >
      <SafetyCardLines card={card} />
    </DefaultSafetyCard>
  );
};

export default EntityBullyCard;
