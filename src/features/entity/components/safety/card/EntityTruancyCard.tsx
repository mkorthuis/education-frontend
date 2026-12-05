import React from 'react';
import DefaultSafetyCard from '@/components/ui/safety/DefaultSafetyCard';
import { FISCAL_YEAR } from '@/utils/environment';
import { useAppSelector } from '@/store/hooks';
import { selectStateTruancyData, selectStateEnrollmentData } from '@/store/slices/safetySlice';
import { EntityKind, useCurrentEntity } from '@/features/entity/entity';
import { SAFETY, IdFallback, safetyParams } from '@/features/entity/bindings/safety';
import { truancyCard } from '@/features/entity/safetyCards';
import { useSafetyCard } from '@/features/entity/components/safety/card/useSafetyCard';
import SafetyCardLines from '@/features/entity/components/safety/card/SafetyCardLines';

const ID_FALLBACK: Record<EntityKind, IdFallback> = { school: 'zero', district: 'none' };

const EntityTruancyCard: React.FC<{ kind: EntityKind }> = ({ kind }) => {
  const { isSelected, handleClick } = useSafetyCard(kind, 'truancy');

  const entity = useCurrentEntity(kind);
  const entityParams = safetyParams(entity, ID_FALLBACK[kind]);

  const entityTruancyData = useAppSelector(state => SAFETY[kind].data.truancy(state, entityParams));
  const stateTruancyData = useAppSelector(state => selectStateTruancyData(state, {}));
  const entityEnrollmentData = useAppSelector(state => SAFETY[kind].data.enrollment(state, entityParams));
  const stateEnrollmentData = useAppSelector(state => selectStateEnrollmentData(state, {}));

  const card = truancyCard(
    { truancy: entityTruancyData, enrollment: entityEnrollmentData },
    { truancy: stateTruancyData, enrollment: stateEnrollmentData },
    parseInt(FISCAL_YEAR),
  );

  return (
    <DefaultSafetyCard
      onClick={handleClick}
      isSelected={isSelected}
      title="Truancies"
      shortTitle="Truancy"
    >
      <SafetyCardLines card={card} />
    </DefaultSafetyCard>
  );
};

export default EntityTruancyCard;
