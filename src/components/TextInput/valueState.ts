// #!/usr/bin/env babel-node
// -*- coding: utf-8 -*-
/** @module TextInput/valueState */
'use strict'
/* !
    region header
    [Project page](https://tsickert.com/react-material-input)

    Copyright Torben Sickert (info["~at~"]tsickert.com) 16.12.2012

    License
    -------

    This library written by Torben Sickert stands under a creative commons
    naming 4.0 international license.
    See https://creativecommons.org/licenses/by/4.0/deed.de
    endregion
*/
// region imports
import type {GenericEvent} from 'react-generic-tools/type'

import type {NormalizedSelection} from '../../type'

import type {
    DataTransformation, ModelState, Properties, ValueState
} from './type'

import {equals, isObject} from 'clientnode'

import {
    getValueFromSelection, parseValue, triggerCallbackIfExists
} from '../../helper'

import {determineValidationState} from './helper'
// endregion
/**
 * Values a value state transition depends on.
 * @property controlled - Whether the value is controlled from the outside.
 * @property event - Event which triggered the value change.
 * @property isSelection - Whether a select field is rendered.
 * @property onChange - Triggers a general change.
 * @property properties - Consolidated properties holding the new value and
 * representation (updated in place).
 * @property representationControlled - Whether the representation is
 * controlled from the outside.
 * @property selectedIndex - Index of a selected suggestion or "-1".
 */
export interface ValueStateTransitionContext<Type = unknown> {
    controlled: boolean
    event: GenericEvent
    isSelection: boolean
    onChange: (event: GenericEvent) => void
    properties: Properties<Type>
    representationControlled: boolean
    selectedIndex: number
}
/**
 * Applies the value of given event (its target or detail) or given value to
 * given properties.
 * @param eventOrValue - Triggering event or new value.
 * @param properties - Properties to apply the value to (updated in place).
 * @returns Given event or "undefined" if a plain value was given.
 */
export const applyGivenValue = <Type = unknown>(
    eventOrValue: GenericEvent<Type> | Type, properties: Properties<Type>
): GenericEvent => {
    let event: GenericEvent
    if (isObject(eventOrValue)) {
        event = eventOrValue as unknown as GenericEvent
        const target: HTMLInputElement | null | undefined =
            event.target as HTMLInputElement | null ||
            event.detail as HTMLInputElement | null
        if (target)
            properties.value = typeof target.value === 'undefined' ?
                null as Type :
                target.value as Type
        else
            properties.value = eventOrValue
    } else
        properties.value = eventOrValue as Type

    // @ts-expect-error Only assigned if an event was given.
    return event
}
/**
 * Maps the current representation to a selection value. Falls back to
 * parsing the representation if no selection matches and searching within
 * the selection isn't configured.
 * @param properties - Consolidated properties.
 * @param selection - Normalized selection to search in.
 * @param transformer - Data transformation to parse values with.
 * @param trim - Whether to trim the representation before parsing.
 * @returns Determined value.
 */
export const determineValueFromRepresentation = <Type = unknown>(
    properties: Properties<Type>,
    selection: NormalizedSelection | null | undefined,
    transformer: DataTransformation,
    trim: boolean
): Type => {
    const result: Type =
        getValueFromSelection<Type>(properties.representation, selection)

    if (result !== null || properties.searchSelection)
        return result

    return parseValue<Type>(
        properties,
        properties.representation as unknown as Type,
        transformer,
        trim
    )
}
/**
 * Determines the next value state from given old one and the new value and
 * representation of given properties. Triggers change, validation, change
 * value, change state and select callbacks if needed.
 * @param oldValueState - Current value state.
 * @param context - Values the transition depends on.
 * @returns Next value state (given one if nothing has changed).
 */
export const determineNextValueState = <Type = unknown>(
    oldValueState: ValueState<Type, ModelState>,
    context: ValueStateTransitionContext<Type>
): ValueState<Type, ModelState> => {
    const {
        controlled,
        event,
        isSelection,
        onChange,
        properties,
        representationControlled,
        selectedIndex
    } = context

    if (
        !representationControlled &&
        oldValueState.representation ===
        properties.representation &&
        /*
            NOTE: Unstable intermediate states have to be
            synced of a suggestion creator was pending.
        */
        !properties.suggestionCreator &&
        selectedIndex === -1
    )
        /*
            NOTE: No representation update and no controlled
            value or representation:

                -> No value update
                -> No state update
                -> Nothing to trigger
        */
        return oldValueState

    const valueState: ValueState<Type, ModelState> = {
        ...oldValueState,
        representation: properties.representation
    }

    if (
        !controlled &&
        equals(oldValueState.value, properties.value)
    )
        /*
            NOTE: No value update and no controlled value:

                -> No state update
                -> Nothing to trigger
        */
        return valueState

    valueState.value = properties.value as null | Type

    let stateChanged = false

    if (oldValueState.modelState.pristine) {
        properties.dirty = true
        properties.pristine = false
        stateChanged = true
    }

    onChange(event)

    if (determineValidationState<Type>(
        properties,
        oldValueState.modelState
    ))
        stateChanged = true

    triggerCallbackIfExists<Properties<Type>>(
        properties,
        'changeValue',
        controlled,
        properties.value,
        event,
        properties
    )

    if (stateChanged && properties.model.state) {
        valueState.modelState = properties.model.state

        triggerCallbackIfExists<Properties<Type>>(
            properties,
            'changeState',
            controlled,
            properties.model.state,
            event,
            properties
        )
    }

    if (isSelection || selectedIndex !== -1)
        triggerCallbackIfExists<Properties<Type>>(
            properties,
            'select',
            controlled,
            event,
            properties
        )

    return valueState
}
