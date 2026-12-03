// #!/usr/bin/env babel-node
// -*- coding: utf-8 -*-
'use strict'
/* !
    region header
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

import type {
    ModelState, Properties, ValueState
} from '../components/TextInput/type'

import {describe, expect, jest, test} from '@jest/globals'

import TextInput from '../components/TextInput/index'
import {
    applyGivenValue,
    determineNextValueState,
    determineValueFromRepresentation
} from '../components/TextInput/valueState'
// endregion
/**
 * Creates properties with a pristine valid model state.
 * @param given - Properties to apply.
 * @returns Created properties.
 */
const createProperties = (
    given: Partial<Properties<string>> = {}
): Properties<string> => ({
    model: {state: {...TextInput.defaultModelState}},
    ...given
} as unknown as Properties<string>)
/**
 * Creates a value state.
 * @param value - Value to hold.
 * @param pristine - Whether the model state is pristine.
 * @returns Created value state.
 */
const createValueState = (
    value: null | string, pristine = true
): ValueState<string, ModelState> => ({
    modelState: {...TextInput.defaultModelState, dirty: !pristine, pristine},
    representation: value ?? '',
    value
})

describe('TextInput/valueState', () => {
    test('applyGivenValue', () => {
        const properties = createProperties()

        expect(applyGivenValue<string>('a', properties)).toBeUndefined()
        expect(properties.value).toStrictEqual('a')

        const event = {target: {value: 'b'}} as unknown as GenericEvent
        expect(applyGivenValue<string>(
            event as unknown as GenericEvent<string>, properties
        )).toBe(event)
        expect(properties.value).toStrictEqual('b')

        applyGivenValue<string>(
            {detail: {value: undefined}} as unknown as GenericEvent<string>,
            properties
        )
        expect(properties.value).toBeNull()

        const object = {target: null}
        applyGivenValue<string>(
            object as unknown as GenericEvent<string>, properties
        )
        expect(properties.value).toBe(object)
    })
    test('determineValueFromRepresentation', () => {
        const selection = [
            {label: 'One', value: 1},
            {label: 'Two', value: 2}
        ]
        /**
         * Determines a value for given representation.
         * @param representation - Representation to map.
         * @param searchSelection - Whether to search within the selection.
         * @returns Determined value.
         */
        const determine = (
            representation: string, searchSelection = false
        ): unknown => determineValueFromRepresentation(
            {
                model: {},
                representation,
                searchSelection,
                type: 'string'
            } as unknown as Properties,
            selection,
            TextInput.transformer,
            false
        )

        expect(determine('Two')).toStrictEqual(2)
        expect(determine('Three')).toStrictEqual('Three')
        expect(determine('Three', true)).toBeNull()
    })
    test('determineNextValueState without changes', () => {
        const onChange = jest.fn()
        const oldValueState = createValueState('a')

        expect(determineNextValueState<string>(oldValueState, {
            controlled: false,
            event: undefined as unknown as GenericEvent,
            isSelection: false,
            onChange,
            properties: createProperties({representation: 'a', value: 'a'}),
            representationControlled: false,
            selectedIndex: -1
        })).toBe(oldValueState)

        // NOTE: Only the representation changed.
        const result = determineNextValueState<string>(oldValueState, {
            controlled: false,
            event: undefined as unknown as GenericEvent,
            isSelection: false,
            onChange,
            properties: createProperties({representation: 'a ', value: 'a'}),
            representationControlled: false,
            selectedIndex: -1
        })
        expect(result).toStrictEqual({...oldValueState, representation: 'a '})
        expect(onChange).not.toHaveBeenCalled()
    })
    test('determineNextValueState with a new value', () => {
        const onChange = jest.fn()
        const onChangeValue = jest.fn()
        const onChangeState = jest.fn()
        const onSelect = jest.fn()
        const properties = createProperties({
            onChangeState,
            onChangeValue,
            onSelect,
            representation: 'b',
            value: 'b'
        })

        const result = determineNextValueState<string>(
            createValueState('a'),
            {
                // NOTE: Controlled inputs trigger callbacks synchronously.
                controlled: true,
                event: undefined as unknown as GenericEvent,
                isSelection: true,
                onChange,
                properties,
                representationControlled: false,
                selectedIndex: -1
            }
        )

        expect(result.value).toStrictEqual('b')
        expect(result.representation).toStrictEqual('b')
        expect(properties.dirty).toStrictEqual(true)
        expect(properties.pristine).toStrictEqual(false)
        expect(onChange).toHaveBeenCalledTimes(1)
        expect(onChangeValue).toHaveBeenCalledWith('b', undefined, properties)
        expect(onChangeState).toHaveBeenCalledTimes(1)
        expect(result.modelState).toBe(properties.model.state)
        expect(onSelect).toHaveBeenCalledTimes(1)
    })
    test('determineNextValueState of a dirty input', () => {
        const onChangeState = jest.fn()
        const onSelect = jest.fn()
        const oldValueState = createValueState('a', false)

        const result = determineNextValueState<string>(oldValueState, {
            controlled: true,
            event: undefined as unknown as GenericEvent,
            isSelection: false,
            onChange: jest.fn(),
            properties: createProperties({
                onChangeState, onSelect, representation: 'b', value: 'b'
            }),
            representationControlled: false,
            selectedIndex: -1
        })

        expect(result.value).toStrictEqual('b')
        // NOTE: Neither pristine nor validation state changed.
        expect(result.modelState).toBe(oldValueState.modelState)
        expect(onChangeState).not.toHaveBeenCalled()
        expect(onSelect).not.toHaveBeenCalled()
    })
})
