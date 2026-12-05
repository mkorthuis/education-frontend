import React from 'react';
import DefaultSafetyCard from '@/components/ui/safety/DefaultSafetyCard';
import { useAppSelector } from '@/store/hooks';
import { EntityKind, useCurrentEntity } from '@/features/entity/entity';
import { SAFETY, IdFallback, safetyParams } from '@/features/entity/bindings/safety';
import { seriousSafetyCard } from '@/features/entity/safetyCards';
import { useSafetyCard } from '@/features/entity/components/safety/card/useSafetyCard';
import SafetyCardLines from '@/features/entity/components/safety/card/SafetyCardLines';

const ID_FALLBACK: Record<EntityKind, IdFallback> = { school: 'zero', district: 'none' };

const EntitySeriousSafetyCard: React.FC<{ kind: EntityKind }> = ({ kind }) => {
  const { isSelected, handleClick } = useSafetyCard(kind, 'serious');

  const entity = useCurrentEntity(kind);
  const entityParams = safetyParams(entity, ID_FALLBACK[kind]);

  const entitySafetyData = useAppSelector(state => SAFETY[kind].data.safety(state, entityParams));

  return (
    <DefaultSafetyCard
      onClick={handleClick}
      isSelected={isSelected}
      title="Serious Safety Events"
      shortTitle="Serious"
    >
      <SafetyCardLines card={seriousSafetyCard(entitySafetyData)} />
    </DefaultSafetyCard>
  );
};

export default EntitySeriousSafetyCard;
