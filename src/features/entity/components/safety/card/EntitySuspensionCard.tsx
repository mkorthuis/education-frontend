import React from 'react';
import DefaultSafetyCard from '@/components/ui/safety/DefaultSafetyCard';
import { useAppSelector } from '@/store/hooks';
import {
  selectStateDisciplineCountData,
  selectStateEnrollmentData,
  selectDisciplineCountTypes
} from '@/store/slices/safetySlice';
import { FISCAL_YEAR } from '@/utils/environment';
import { EntityKind, useCurrentEntity } from '@/features/entity/entity';
import { SAFETY, IdFallback, safetyParams } from '@/features/entity/bindings/safety';
import { suspensionCard } from '@/features/entity/safetyCards';
import { useSafetyCard } from '@/features/entity/components/safety/card/useSafetyCard';
import SafetyCardLines from '@/features/entity/components/safety/card/SafetyCardLines';

const ID_FALLBACK: Record<EntityKind, IdFallback> = { school: 'zero', district: 'none' };

const EntitySuspensionCard: React.FC<{ kind: EntityKind }> = ({ kind }) => {
  const { isSelected, handleClick } = useSafetyCard(kind, 'suspension');

  const entity = useCurrentEntity(kind);
  const entityParams = safetyParams(entity, ID_FALLBACK[kind]);

  const entityDisciplineData = useAppSelector(state => SAFETY[kind].data.disciplineCount(state, entityParams));
  const stateDisciplineData = useAppSelector(state => selectStateDisciplineCountData(state, {}));
  const entityEnrollmentData = useAppSelector(state => SAFETY[kind].data.enrollment(state, entityParams));
  const stateEnrollmentData = useAppSelector(state => selectStateEnrollmentData(state, {}));
  const disciplineCountTypes = useAppSelector(selectDisciplineCountTypes);

  const card = suspensionCard(
    { disciplineCount: entityDisciplineData, enrollment: entityEnrollmentData },
    { disciplineCount: stateDisciplineData, enrollment: stateEnrollmentData },
    disciplineCountTypes,
    parseInt(FISCAL_YEAR),
  );

  return (
    <DefaultSafetyCard
      onClick={handleClick}
      isSelected={isSelected}
      title="Suspensions and Expulsions"
      shortTitle="Suspend"
    >
      <SafetyCardLines card={card} />
    </DefaultSafetyCard>
  );
};

export default EntitySuspensionCard;
