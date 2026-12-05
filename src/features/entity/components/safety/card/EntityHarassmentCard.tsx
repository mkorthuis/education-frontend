import React from 'react';
import DefaultSafetyCard from '@/components/ui/safety/DefaultSafetyCard';
import { FISCAL_YEAR } from '@/utils/environment';
import { useAppSelector } from '@/store/hooks';
import { selectStateHarassmentData, selectStateEnrollmentData } from '@/store/slices/safetySlice';
import { EntityKind, useCurrentEntity } from '@/features/entity/entity';
import { SAFETY, IdFallback, safetyParams } from '@/features/entity/bindings/safety';
import { harassmentCard } from '@/features/entity/safetyCards';
import { useSafetyCard } from '@/features/entity/components/safety/card/useSafetyCard';
import SafetyCardLines from '@/features/entity/components/safety/card/SafetyCardLines';

const ID_FALLBACK: Record<EntityKind, IdFallback> = { school: 'zero', district: 'none' };

const EntityHarassmentCard: React.FC<{ kind: EntityKind }> = ({ kind }) => {
  const { isSelected, handleClick } = useSafetyCard(kind, 'harassment');

  const entity = useCurrentEntity(kind);
  const entityParams = safetyParams(entity, ID_FALLBACK[kind]);

  const entityHarassmentData = useAppSelector(state => SAFETY[kind].data.harassment(state, entityParams));
  const stateHarassmentData = useAppSelector(state => selectStateHarassmentData(state, {}));
  const entityEnrollmentData = useAppSelector(state => SAFETY[kind].data.enrollment(state, entityParams));
  const stateEnrollmentData = useAppSelector(state => selectStateEnrollmentData(state, {}));

  const card = harassmentCard(
    { harassment: entityHarassmentData, enrollment: entityEnrollmentData },
    { harassment: stateHarassmentData, enrollment: stateEnrollmentData },
    parseInt(FISCAL_YEAR),
  );

  return (
    <DefaultSafetyCard
      onClick={handleClick}
      isSelected={isSelected}
      title="Harassments"
      shortTitle="Harass"
    >
      <SafetyCardLines card={card} />
    </DefaultSafetyCard>
  );
};

export default EntityHarassmentCard;
