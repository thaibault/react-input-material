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
import type {Mapping} from 'clientnode'

import type {
    DefaultProperties,
    ModelState,
    Properties,
    Props,
    ValueState
} from '../components/TextInput/type'

import {copy, extend} from 'clientnode'
import {describe, expect, test} from '@jest/globals'

import TextInput from '../components/TextInput/index'
import {
    determineControlState,
    determineEditor,
    determineTransformer,
    determineTypeConstraints,
    deriveMissingPropertiesFromState,
    getConsolidatedProperties
} from '../components/TextInput/properties'
// endregion
const DEFAULT_PROPERTIES =
    TextInput.defaultProperties as unknown as DefaultProperties<unknown>
/**
 * Consolidates given properties like the component does on its first render:
 * Given properties extend the default ones and missing values are taken from
 * the initial internal state.
 * @param given - Properties to apply.
 * @param controlled - Whether the value is controlled.
 * @returns Consolidated properties.
 */
const consolidate = <Type = unknown>(
    given: Props<Type> = {}, controlled = false
): Properties<Type> => {
    const properties: Props<Type> = extend<Props<Type>>(
        true, copy(TextInput.defaultProperties as Props<Type>), given
    )

    deriveMissingPropertiesFromState<Type>(
        properties,
        {
            editorIsActive: false,
            hidden: undefined,
            showDeclaration: false,
            valueState: {
                modelState: {...TextInput.defaultModelState},
                representation: undefined,
                value: null
            }
        },
        false
    )

    return getConsolidatedProperties<Type>(
        properties,
        DEFAULT_PROPERTIES as DefaultProperties<Type>,
        TextInput.transformer,
        controlled
    )
}

describe('TextInput/properties', () => {
    test('determineControlState', () => {
        const onChange = (): void => {
            // Do nothing.
        }

        expect(determineControlState({}, {})).toStrictEqual(
            {controlled: false, representationControlled: false}
        )
        expect(determineControlState({value: 'a'}, {})).toStrictEqual(
            {controlled: false, representationControlled: false}
        )
        expect(determineControlState({onChange, value: 'a'}, {}))
            .toStrictEqual({controlled: true, representationControlled: false})
        expect(determineControlState(
            {model: {value: 'a'}, onChangeValue: onChange, representation: 'a'},
            {}
        )).toStrictEqual({controlled: true, representationControlled: true})
        expect(determineControlState(
            {onChange, value: 'a'}, {enforceUncontrolled: true}
        )).toStrictEqual({controlled: false, representationControlled: false})
    })
    test('determineTransformer', () => {
        const base = TextInput.transformer

        expect(determineTransformer({}, base))
            .toStrictEqual({transformer: base, type: 'string'})
        expect(determineTransformer({model: {type: 'number'}}, base).type)
            .toStrictEqual('number')

        const format = {final: {transform: (): string => 'x'}}
        const {transformer, type} =
            determineTransformer({transformer: {format}, type: 'number'}, base)
        expect(type).toStrictEqual('number')
        expect(transformer).not.toBe(base)
        expect(transformer.number.format?.final.transform)
            .toBe(format.final.transform)
        expect(transformer.string).toBe(base.string)
        // NOTE: The base transformation is left untouched.
        expect(base.number.format?.final.transform)
            .not.toBe(format.final.transform)
    })
    test('deriveMissingPropertiesFromState', () => {
        const valueState: ValueState<string, ModelState> = {
            modelState: {...TextInput.defaultModelState},
            representation: 'state',
            value: 'state'
        }
        const state = {
            editorIsActive: true,
            hidden: false,
            showDeclaration: true,
            valueState
        }

        const properties: Props<string> = {}
        deriveMissingPropertiesFromState<string>(properties, state, false)
        expect(properties).toMatchObject({
            editorIsActive: true,
            hidden: false,
            representation: 'state',
            showDeclaration: true
        })

        const changedValue: Props<string> = {
            editorIsActive: false, representation: 'given', value: 'new'
        }
        deriveMissingPropertiesFromState<string>(changedValue, state, false)
        expect(changedValue.editorIsActive).toStrictEqual(false)
        // NOTE: A new value has to re-determine its representation.
        expect(changedValue.representation).toBeUndefined()

        const controlledRepresentation: Props<string> =
            {representation: 'given', value: 'new'}
        deriveMissingPropertiesFromState<string>(
            controlledRepresentation, state, true
        )
        expect(controlledRepresentation.representation)
            .toStrictEqual('given')
    })
    test('getConsolidatedProperties', () => {
        const plain = consolidate<string>({name: 'a', value: 'value'})
        expect(plain.value).toStrictEqual('value')
        expect(plain.representation).toStrictEqual('value')
        expect(plain.selectableEditor).toStrictEqual(false)
        expect(plain.model.state?.valid).toStrictEqual(true)

        expect(consolidate({editor: 'code'}).editorIsActive)
            .toStrictEqual(true)
        expect(consolidate({editor: 'code', selectableEditor: true})
            .editorIsActive).toStrictEqual(false)
        expect(consolidate({editor: 'text', selectableEditor: true})
            .selectableEditor).toStrictEqual(false)

        expect(consolidate<number>({type: 'number', value: 2}).representation)
            .toStrictEqual('2')
        // NOTE: Untrimmed values are only parsed for uncontrolled inputs.
        expect(consolidate({model: {trim: true}, value: ' a '}).value)
            .toStrictEqual('a')
        expect(consolidate({model: {trim: true}, value: ' a '}, true).value)
            .toStrictEqual(' a ')
        expect(consolidate({required: true}).model.state?.invalidRequired)
            .toStrictEqual(true)
    })
    test('determineEditor', () => {
        for (const [expected, given] of [
            [{isAdvancedEditor: false, isCodeEditor: false}, {}],
            [
                {isAdvancedEditor: true, isCodeEditor: true},
                {editor: 'code'}
            ],
            [
                {isAdvancedEditor: true, isCodeEditor: true},
                {editor: 'code(javascript)'}
            ],
            [
                {isAdvancedEditor: true, isCodeEditor: false},
                {editor: 'richtext'}
            ],
            [
                {isAdvancedEditor: true, isCodeEditor: false},
                {editor: 'richtext(simple)'}
            ],
            [
                {isAdvancedEditor: false, isCodeEditor: false},
                {editor: 'code', selectableEditor: true}
            ],
            [
                {isAdvancedEditor: false, isCodeEditor: false},
                {editor: 'code', type: 'number'}
            ],
            [
                {isAdvancedEditor: false, isCodeEditor: false},
                {editor: 'code', selection: ['a']}
            ]
        ] as Array<[Mapping<boolean>, Props]>)
            expect(determineEditor(consolidate(given))).toStrictEqual(expected)
    })
    test('determineTypeConstraints', () => {
        /**
         * Determines constraints for given properties.
         * @param given - Properties to apply.
         * @returns Determined constraints.
         */
        const determine = (given: Props): Mapping<unknown> =>
            determineTypeConstraints(consolidate(given), TextInput.transformer)

        expect(determine({})).toStrictEqual({})
        expect(determine({editor: 'text'})).toStrictEqual({rows: 4})
        expect(determine({maximumLength: 5, minimumLength: 2}))
            .toStrictEqual({maximumLength: 5, minimumLength: 2})
        expect(determine({type: 'number'})).toStrictEqual({step: 1})
        expect(determine({maximum: 5, minimum: -5, step: 2, type: 'number'}))
            .toStrictEqual({max: 5, min: -5, step: 2})
        expect(determine({maximum: 60, minimum: 0, type: 'time'}))
            .toMatchObject({max: expect.any(String), step: 1})
        expect(determine({type: 'boolean'})).toStrictEqual({})
    })
})
